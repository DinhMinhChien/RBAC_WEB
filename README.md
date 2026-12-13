# RBAC Fullstack

## Backend
cd backend
npm install
cp .env.example .env     # điền MONGODB_URI, JWT_SECRET
# SỬA dữ liệu thật trong seed.js (mảng USERS) rồi:
node seed.js
node server.js           # http://localhost:3001

## Frontend
Mở frontend/index.html bằng VS Code Live Server (http://127.0.0.1:5500).
