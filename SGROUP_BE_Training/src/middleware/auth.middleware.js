import { verifyToken } from "../utils/jwtHelper.js";
import { UnauthorizedError, ForbiddenError } from "../core/error.response.js";
import { getUserAccess, hasPermission, requireActor } from "../services/authorization.service.js";

const PASSWORD_CHANGE_ROUTES = new Set(["GET /auth/me", "GET /users/me", "PUT /users/me/password"]);

const authenticate = async (req, res, next) => {
  try {
    const match = typeof req.headers.authorization === "string" && /^Bearer\s+(\S+)$/i.exec(req.headers.authorization);
    if (!match) throw new UnauthorizedError("Bearer token is required");
    const payload = verifyToken(match[1]);

    req.user = await getUserAccess(payload.id);
    // Token cấp trước lần đổi / đặt lại mật khẩu gần nhất → phiên đã bị thu hồi
    if ((payload.ver ?? 0) !== (req.user.token_version ?? 0)) throw new UnauthorizedError("Session has been revoked; please log in again");
    // Đang dùng mật khẩu tạm do Admin cấp: chỉ được xem hồ sơ và đổi mật khẩu
    if (req.user.must_change_password && !PASSWORD_CHANGE_ROUTES.has(`${req.method} ${req.baseUrl}${req.path}`.replace(/\/$/, ""))) {
      throw new ForbiddenError("You must change your temporary password first");
    }
    next();
  } catch (error) {
    if (["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(error.name)) {
      return next(new UnauthorizedError("Invalid or expired token"));
    }
    next(error);
  }
};

const authorizePermissions = (...permissions) => (req, res, next) => {
  try {
    requireActor(req.user);
    if (!permissions.every((permission) => hasPermission(req.user, permission))) throw new ForbiddenError("Insufficient permissions");
    next();
  } catch (error) { next(error); }
};

export { authenticate, authorizePermissions };
