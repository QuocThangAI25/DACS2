// Nạp dữ liệu mẫu (tài khoản demo + 1 lớp mẫu). Chạy lại nhiều lần cũng không tạo trùng.
import { readFile } from "node:fs/promises";
import pool from "../src/config/db.config.js";

pool.options.connectionTimeoutMillis = 5000;
try {
  await pool.query(await readFile(new URL("../database/seed-demo.sql", import.meta.url), "utf8"));
  console.log("Demo data ready (seed-demo.sql)");
} catch (error) {
  console.error("Demo seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
