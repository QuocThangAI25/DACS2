import app from "./src/app.js";
import { config } from "./src/config/env.config.js";
import { runDeadlineReminders } from "./src/services/notifications.service.js";

app.listen(config.app.port, () => {
  console.log(`Server is running on port http://localhost:${config.app.port}`);
});

// Nhắc hạn nộp: kiểm tra ngay khi chạy và mỗi 10 phút (mỗi người chỉ được nhắc 1 lần / bài tập)
const REMINDER_INTERVAL_MS = 10 * 60 * 1000;
setTimeout(runDeadlineReminders, 5000);
setInterval(runDeadlineReminders, REMINDER_INTERVAL_MS).unref();
