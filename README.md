# RBAC Fullstack

Ứng dụng quản lý người dùng, vai trò và quyền truy cập.

## Yêu cầu

- Node.js và npm
- MongoDB (local hoặc MongoDB Atlas)
- VS Code với extension Live Server để chạy frontend

## Cấu trúc dự án

```text
backend/   API Express và MongoDB
frontend/  Giao diện web
```

## Chạy backend

Mở PowerShell tại thư mục dự án:

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Mở `backend/.env` và cấu hình:

- `MONGODB_URI`: connection string của MongoDB
- `JWT_SECRET`: chuỗi bí mật dùng để ký access token
- `PORT`: cổng backend, mặc định `3001`
- `ACCESS_TOKEN_TTL`: thời hạn access token tính bằng giây
- `CORS_ORIGINS`: các origin được phép gọi API; mặc định cho phép Live Server ở cổng `5500`

Không đưa file `.env` lên GitHub.

### Tạo dữ liệu thử nghiệm

```powershell
npm run seed
```

**Lưu ý:** seed xóa toàn bộ dữ liệu hiện có trong các collection users, roles và permissions trước khi tạo lại dữ liệu từ `seed.js`. Chỉ chạy với database dùng để phát triển/thử nghiệm.

### Khởi động API

```powershell
npm start
```

API chạy tại `http://localhost:3001/api/v1`.

## Chạy frontend

Trong VS Code, mở `frontend/index.html` bằng Live Server. Mặc định frontend chạy tại `http://127.0.0.1:5500` và gọi API tại `http://localhost:3001/api/v1`.

Nếu thay đổi địa chỉ hoặc cổng frontend, cập nhật `CORS_ORIGINS` trong `backend/.env` rồi khởi động lại backend. Nếu thay đổi địa chỉ API, cập nhật `API_BASE` trong `frontend/index.html`.
