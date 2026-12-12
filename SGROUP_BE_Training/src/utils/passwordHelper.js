import bcrypt from "bcrypt";
import { randomInt } from "node:crypto";
import { BadRequestError } from "../core/error.response.js";

const hasLetterAndDigit = (password) => /\p{L}/u.test(password) && /\p{Nd}/u.test(password);

const hashPassword = async (password) => {
    return bcrypt.hash(password, 10);
};

const comparePassword = async (password, passwordHash) => {
    return bcrypt.compare(password, passwordHash);
};

// Luật chung cho mọi mật khẩu mới (đổi, đặt lại)
const validateNewPassword = (password) => {
  if (typeof password !== "string" || [...password].length < 6 || Buffer.byteLength(password, "utf8") > 72) {
    throw new BadRequestError("Password must contain at least 6 characters and at most 72 UTF-8 bytes");
  }
  if (!hasLetterAndDigit(password)) throw new BadRequestError("Password must contain at least one letter and one digit");
  return password;
};

// Mật khẩu tạm 10 ký tự, bỏ các ký tự dễ nhầm (0/O, 1/l/I), luôn có cả chữ và số
const generateTemporaryPassword = () => {
  const letters = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const digits = "23456789";
  const all = letters + digits;
  const chars = [letters[randomInt(letters.length)], digits[randomInt(digits.length)]];
  while (chars.length < 10) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
};

export { hashPassword, comparePassword, hasLetterAndDigit, validateNewPassword, generateTemporaryPassword };
