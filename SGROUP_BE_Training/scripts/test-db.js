// Tạo lại database test riêng (<DB_NAME>_test) từ đầu: schema + RBAC + toàn bộ migration.
// Không bao giờ đụng tới database thật.
import { readFile, readdir } from "node:fs/promises";
import pg from "pg";
import { config } from "../src/config/env.config.js";

export const testDbName = process.env.TEST_DB_NAME || `${config.db.database}_test`;
if (testDbName === config.db.database) throw new Error("Test database must differ from the real database");

const connect = (database) => new pg.Client({ ...config.db, database, connectionTimeoutMillis: 5000 });
const root = new URL("../database/", import.meta.url);

const admin = connect("postgres");
await admin.connect();
await admin.query(`DROP DATABASE IF EXISTS "${testDbName}" WITH (FORCE)`);
await admin.query(`CREATE DATABASE "${testDbName}"`);
await admin.end();

// Cùng thứ tự với docker-entrypoint-initdb.d trong docker-compose.yml
const migrations = (await readdir(new URL("migrations/", root))).filter((n) => /^\d+_[a-z0-9_]+\.sql$/.test(n)).sort();
const files = ["schema.sql", "seed-rbac.sql", ...migrations.map((n) => `migrations/${n}`)];
const db = connect(testDbName);
await db.connect();
for (const file of files) await db.query(await readFile(new URL(file, root), "utf8"));
await db.end();
console.log(`Test database "${testDbName}" ready (${files.length} SQL files)`);
