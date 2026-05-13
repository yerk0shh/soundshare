const { prisma } = require("../db");
const { verifyAccessToken } = require("../utils/jwt");

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
      const error = new Error("Missing bearer token");
      error.status = 401;
      throw error;
    }
    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({ where: { id: BigInt(payload.sub) } });
    if (!user) {
      const error = new Error("Invalid token user");
      error.status = 401;
      throw error;
    }
    req.user = user;
    next();
  } catch (error) {
    error.status = error.status || 401;
    next(error);
  }
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) {
      const error = new Error("Authentication required");
      error.status = 401;
      return next(error);
    }
    if (!roles.includes(req.user.role)) {
      const error = new Error("Forbidden");
      error.status = 403;
      return next(error);
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
