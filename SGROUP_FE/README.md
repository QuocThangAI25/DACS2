# SGroup Classroom – Frontend

Giao diện quản lý lớp học cho backend `../SGROUP_BE_Training` (Express + PostgreSQL + JWT).

**Công nghệ:** React 19 + Vite + TypeScript, **CSS thuần** (không Tailwind), TanStack Query, React Router, sonner (thông báo), lucide-react (icon).
Phong cách "game 2D/3D": viền đậm + bóng đổ dày, mỗi lớp là một "thế giới", bài học là "chặng", bài tập là "trùm".
Font: Be Vietnam Pro (chữ), Bricolage Grotesque (tiêu đề, con số), Pixelify Sans (nhãn pixel).

### Sửa giao diện

Toàn bộ style nằm trong **`src/styles/game.css`**:
- Đầu file là các biến màu (`--accent`, `--lime`, `--coral`, `--gold`, …) – đổi ở đây là đổi cả app.
- Class đặt tên kiểu BEM: `.card`, `.btn--primary`, `.hero__title`, … dùng trong JSX qua `className="..."`.
- Màu theo vai trò: `.app[data-role="mentor"|"admin"]` đổi biến `--role`.

## Chạy

```bash
# 1. Backend (cổng 3000) – cần PostgreSQL và file .env đúng
cd ../SGROUP_BE_Training && npm run dev

# 2. Frontend (cổng 5173)
cd ../SGROUP_FE && npm install && npm run dev
```

Mở http://localhost:5173.

Backend chưa bật CORS nên khi dev, Vite proxy mọi request `/api/*` sang `http://localhost:3000/*`
(đổi bằng biến `VITE_API_TARGET`). Cookie `refreshToken` (path `/auth/refresh`) được viết lại thành `/api/auth/refresh`
để luồng làm mới token hoạt động. Khi deploy, cần cấu hình reverse proxy tương tự (hoặc bật CORS + đặt `VITE_API_URL`).

## Vai trò & màn hình

| Vai trò | Xác định | Làm được |
|---|---|---|
| Quản trị (ADMIN) | có quyền `users:write` | Tạo/xoá lớp, thêm thành viên, gán mentor, quản lý người dùng, chấm bài |
| Mentor | MEMBER được gán `mentor_id` của lớp | Thêm bài học/bài tập, thêm/xoá thành viên, xem tiến độ, chấm bài lớp mình |
| Học viên | MEMBER còn lại | Xem bài học, đánh dấu hoàn thành, nộp bài (nháp/nộp/nộp lại), xem điểm & nhận xét |

Trang Tổng quan khác nhau theo vai trò: học viên (XP, cấp độ, chuỗi ngày, huy hiệu), mentor (hàng chờ chấm bài),
admin (bảng điều khiển toàn hệ thống). Các trang khác: Lớp học · Chi tiết lớp (Bản đồ chặng, Nhiệm vụ, Đồng đội) ·
Bài học · Bài tập (nộp bài / chấm bài ngay trong trang) · Người dùng (admin) · Hồ sơ (đổi ảnh đại diện).

XP, cấp độ, sao, chuỗi ngày và huy hiệu **được tính ở frontend** (`src/lib/game.ts`) từ dữ liệu thật
(bài học đã hoàn thành + bài nộp đã chấm); backend không lưu các số này.

## Hạn chế do backend hiện tại

- Chỉ ADMIN đọc được danh sách người dùng, nên mentor/học viên thấy thành viên khác dưới dạng `Thành viên #mã`.
  Muốn hiện tên, backend nên trả kèm `name` trong `/class-members` và `/submissions`.
- Chưa có API sửa lớp học (`PUT /classes/:id`), nên giao diện chỉ có tạo và xoá lớp.
- Danh sách lấy tối đa 100 bản ghi/lần (giới hạn `limit` của backend).

## Cấu trúc

```
src/
  styles/     game.css (toàn bộ CSS)
  lib/        api.ts (axios + refresh token), auth.tsx, queries.ts (React Query), types.ts, format.ts, game.ts (XP/cấp độ), utils.ts
  components/ app-layout.tsx (sidebar + HUD), common.tsx, dialogs.tsx (hộp thoại <dialog>), ui.tsx (avatar, thanh tiến độ, hình SVG)
  pages/      auth-pages, dashboard, classes, class-detail, lessons, assignments, users
```
