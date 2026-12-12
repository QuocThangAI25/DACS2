import express from "express";
import swaggerUi from "swagger-ui-express";
import { openapi } from "./docs/openapi.js";
import router from "./routes/route.js";
import errorHandler from "./middleware/errorHandler.js";
import { NotFoundError } from "./core/error.response.js";

const app = express();
// Chạy sau nginx (Docker): tin header X-Forwarded-For để lấy IP thật của người dùng (giới hạn số lần đăng nhập theo IP).
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || 1);
app.use(express.json());
// Tài liệu API: http://localhost:3000/api-docs
app.get("/api-docs.json", (req, res) => res.json(openapi));
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapi, { customSiteTitle: "S-Group API", swaggerOptions: { persistAuthorization: true } }));
app.use("/", router);
app.use((req, res, next) => next(new NotFoundError("Route not found")));
app.use(errorHandler);
export default app;
