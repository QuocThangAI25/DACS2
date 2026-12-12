/**
 * Địa chỉ trang web dùng trong link email (xác nhận email, đặt lại mật khẩu).
 *
 * Ưu tiên địa chỉ mà người dùng đang mở web (header Origin trình duyệt gửi kèm) → đổi Wi-Fi / đổi IP
 * không phải sửa .env. Chỉ tin Origin là localhost hoặc IP mạng nội bộ (192.168.x, 10.x, 172.16–31.x),
 * hoặc đúng APP_URL: nếu không, kẻ gian có thể giả header để email chứa link dẫn tới trang của họ.
 */
const fallback = () => (process.env.APP_URL || "http://localhost:5173").replace(/\/$/, "");

const PRIVATE_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;

const appUrlFor = (origin) => {
  if (typeof origin !== "string" || !origin) return fallback();
  let url;
  try { url = new URL(origin); } catch { return fallback(); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.pathname !== "/") return fallback();
  if (url.origin === fallback() || PRIVATE_HOST.test(url.hostname)) return url.origin;
  return fallback();
};

export { appUrlFor };
