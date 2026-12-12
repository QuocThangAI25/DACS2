import nodemailer from "nodemailer";

// Cấu hình qua .env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM)
// Khi chạy test tự động (NODE_ENV=test) tuyệt đối không gửi mail thật
const configured = () => process.env.NODE_ENV !== "test" && Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

let transporter;
const getTransporter = () => {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
};

/**
 * Gửi email. Chưa cấu hình SMTP:
 * - khi dev: in nội dung ra console để vẫn test được luồng quên mật khẩu;
 * - khi production: báo lỗi (không bao giờ in link đặt lại mật khẩu ra log production).
 */
const sendMail = async ({ to, subject, text, html }) => {
  if (!configured()) {
    if (process.env.NODE_ENV === "production") throw new Error("SMTP is not configured");
    console.log(`\n[mail – chưa cấu hình SMTP, chỉ in ra đây]\nTo: ${to}\nSubject: ${subject}\n${text}\n`);
    return { previewed: true };
  }
  return getTransporter().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text, html });
};

export { sendMail };
