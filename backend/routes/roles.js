const express = require("express");
const Role = require("../models/Role");
const User = require("../models/User");
const Permission = require("../models/Permission");
const { authenticate, requirePermission } = require("../middleware/auth");
const { missingPermissions, loadRole } = require("../utils/rbac");
const { fail, detail, notAllowedFields, parsePaging, parseSort, escapeRegex, pageMeta, roleView } = require("../utils/http");

const router = express.Router();
router.use(authenticate);

const countUsers = (roleId) => User.countDocuments({ roles: roleId, status: { $ne: "deleted" } });

async function checkPermissionList(perms) {
  if (!Array.isArray(perms) || !perms.every((p) => typeof p === "string"))
    return { status: 400, code: "VALIDATION_ERROR", message: "Dữ liệu đầu vào không hợp lệ.",
      details: [detail("permissions", "INVALID_TYPE", "permissions phải là mảng mã quyền.")] };
  const known = new Set((await Permission.find({ code: { $in: perms } })).map((p) => p.code));
  const unknown = [...new Set(perms)].filter((p) => !known.has(p));
  if (unknown.length)
    return { status: 400, code: "PERMISSION_NOT_FOUND", message: "Có mã quyền không tồn tại.",
      details: unknown.map((p) => detail("permissions", "NOT_FOUND", `Quyền '${p}' không tồn tại.`)) };
  return null;
}

// R1
router.get("/", requirePermission("roles:read"), async (req, res) => {
  const details = [];
  const { page, limit } = parsePaging(req.query, details);
  const sort = parseSort(req.query.sort || "name", ["name", "code", "createdAt"], details);
  if (req.query.q !== undefined && typeof req.query.q !== "string") details.push(detail("q", "INVALID_VALUE", "q phải là chuỗi."));
  if (details.length) return fail(res, 400, "INVALID_QUERY_PARAMETER", "Tham số truy vấn không hợp lệ.", details);

  const filter = {};
  if (req.query.q && req.query.q.trim()) {
    const re = { $regex: escapeRegex(req.query.q.trim()), $options: "i" };
    filter.$or = [{ name: re }, { code: re }];
  }
  const [roles, totalItems] = await Promise.all([
    Role.find(filter).sort({ ...sort, _id: 1 }).skip((page - 1) * limit).limit(limit),
    Role.countDocuments(filter),
  ]);
  const counts = await Promise.all(roles.map((r) => countUsers(r._id)));
  res.json({ data: roles.map((r, i) => roleView(r, counts[i])), meta: pageMeta(page, limit, totalItems) });
});

// R2
router.post("/", requirePermission("roles:create"), async (req, res) => {
  const body = req.body || {};
  const details = notAllowedFields(body, ["code", "name", "description", "permissions"]);
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  const perms = body.permissions === undefined ? [] : body.permissions;
  const bad = await checkPermissionList(perms);
  if (bad) return fail(res, bad.status, bad.code, bad.message, bad.details);
  const missing = missingPermissions(perms, req.permissions);
  if (missing.length) return fail(res, 403, "PRIVILEGE_ESCALATION", `Bạn không thể cấp quyền mình không có: ${missing.join(", ")}.`);
  if (typeof body.code === "string" && (await Role.exists({ code: body.code.trim() })))
    return fail(res, 409, "ROLE_CODE_EXISTS", "Mã vai trò đã tồn tại.");

  const role = await Role.create({
    code: body.code, name: body.name, description: body.description ?? null, permissions: [...new Set(perms)],
  });
  res.status(201).location(`${req.baseUrl}/${role._id}`).json(roleView(role, 0));
});

// R3
router.get("/:roleId", requirePermission("roles:read"), loadRole, async (req, res) => {
  res.json(roleView(req.role, await countUsers(req.role._id)));
});

// R4
router.patch("/:roleId", requirePermission("roles:update"), loadRole, async (req, res) => {
  const body = req.body || {};
  const details = notAllowedFields(body, ["name", "description"]);
  for (const f of ["name", "description"])
    if (f in body && body[f] !== null && typeof body[f] !== "string") details.push(detail(f, "INVALID_TYPE", `${f} phải là chuỗi.`));
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  for (const k of ["name", "description"]) if (k in body) req.role[k] = body[k];
  await req.role.save();
  res.json(roleView(req.role, await countUsers(req.role._id)));
});

// R5
router.delete("/:roleId", requirePermission("roles:delete"), loadRole, async (req, res) => {
  if (req.role.isSystem) return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể xóa vai trò hệ thống.");
  if ((await countUsers(req.role._id)) > 0) return fail(res, 409, "ROLE_IN_USE", "Vai trò đang được gán cho người dùng.");
  await req.role.deleteOne();
  res.status(204).end();
});

// RP1
router.get("/:roleId/permissions", requirePermission("roles:read"), loadRole, async (req, res) => {
  const items = await Permission.find({ code: { $in: req.role.permissions } }).sort({ resource: 1, code: 1 });
  res.json({
    data: items.map((p) => ({ code: p.code, resource: p.resource, action: p.action, description: p.description })),
    meta: { totalItems: items.length },
  });
});

// RP2
router.put("/:roleId/permissions", requirePermission("roles:update"), loadRole, async (req, res) => {
  if (req.role.isSystem) return fail(res, 409, "SYSTEM_ROLE_PROTECTED", "Không thể đổi bộ quyền của vai trò hệ thống.");
  const body = req.body || {};
  const details = notAllowedFields(body, ["permissions"]);
  if (details.length) return fail(res, 400, "VALIDATION_ERROR", "Dữ liệu đầu vào không hợp lệ.", details);
  const bad = await checkPermissionList(body.permissions);
  if (bad) return fail(res, bad.status, bad.code, bad.message, bad.details);

  const next = [...new Set(body.permissions)];
  const prev = req.role.permissions;
  const changed = [...next.filter((p) => !prev.includes(p)), ...prev.filter((p) => !next.includes(p))];
  const missing = missingPermissions(changed, req.permissions);
  if (missing.length) return fail(res, 403, "PRIVILEGE_ESCALATION", `Bạn không thể thêm/bớt quyền mình không có: ${missing.join(", ")}.`);

  req.role.permissions = next;
  await req.role.save();
  res.json(roleView(req.role, await countUsers(req.role._id)));
});

module.exports = router;
