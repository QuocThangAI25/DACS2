import jwt from "jsonwebtoken";
import { config } from "../config/env.config.js";
import { isUuid } from "./idHelper.js";

const verify = (token, secret, type) => {
  const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
  if (!payload || typeof payload !== "object" || payload.tokenType !== type || !isUuid(payload.id)) {
    throw new jwt.JsonWebTokenError("Invalid token payload");
  }
  return payload;
};

// ver = users.token_version lúc cấp token; đổi mật khẩu làm version tăng → token cũ bị từ chối
const generateToken = (payload) => jwt.sign({ id: payload.id, ver: payload.ver ?? 0, tokenType: "access" }, config.jwt.access_token_secret, { algorithm: "HS256", expiresIn: config.jwt.access_token_expiresIn });
const verifyToken = (token) => verify(token, config.jwt.access_token_secret, "access");
const generateRefreshToken = (payload) => jwt.sign({ id: payload.id, ver: payload.ver ?? 0, tokenType: "refresh" }, config.jwt.refresh_token_secret, { algorithm: "HS256", expiresIn: config.jwt.refresh_token_expiresIn });
const verifyRefreshToken = (token) => verify(token, config.jwt.refresh_token_secret, "refresh");

// "Vé chờ xác nhận email": chỉ dùng để hỏi "tài khoản này đã xác nhận chưa?" – không đăng nhập được bằng vé này
const generatePendingTicket = (id) => jwt.sign({ id, tokenType: "pending-verify" }, config.jwt.access_token_secret, { algorithm: "HS256", expiresIn: "24h" });
const verifyPendingTicket = (token) => verify(token, config.jwt.access_token_secret, "pending-verify");

export {
  generatePendingTicket,
  verifyPendingTicket,
  generateToken,
  verifyToken,
  generateRefreshToken,
  verifyRefreshToken,
};
