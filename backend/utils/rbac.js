const Role = require("../models/Role");
const User = require("../models/User");
const { fail, isObjectId } = require("./http");

// Những quyền trong danh sách mà người gọi KHÔNG có
const missingPermissions = (codes, myPermissions) => [...new Set(codes)].filter((c) => !myPermissions.has(c));

// user có phải super-admin active cuối cùng không
async function isLastSuperAdmin(user) {
  const sa = await Role.findOne({ code: "super-admin" });
  if (!sa || !user.roles.some((r) => String(r._id || r) === String(sa._id))) return false;
  const others = await User.countDocuments({ _id: { $ne: user._id }, status: "active", roles: sa._id });
  return others === 0;
}

// Middleware nạp role theo :roleId
async function loadRole(req, res, next) {
  const { roleId } = req.params;
  const role = isObjectId(roleId) ? await Role.findById(roleId) : null;
  if (!role) return fail(res, 404, "ROLE_NOT_FOUND", "Không tìm thấy vai trò.");
  req.role = role;
  next();
}

module.exports = { missingPermissions, isLastSuperAdmin, loadRole };
