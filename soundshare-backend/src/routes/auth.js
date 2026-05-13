const express = require("express");
const bcrypt = require("bcryptjs");
const rateLimit = require("express-rate-limit");
const { RedisStore } = require("rate-limit-redis");
const { z } = require("zod");
const { prisma } = require("../db");
const { config } = require("../config");
const { validate } = require("../middleware/validate");
const { signAccessToken } = require("../utils/jwt");
const { randomToken, sha256 } = require("../utils/crypto");
const { getRedisClient } = require("../redis");
const { enqueueEmail } = require("../queues/emailQueue");

const router = express.Router();
const PASSTHROUGH = (_req, _res, next) => next();

async function buildLimiter(prefix, max) {
  if (config.NODE_ENV === "test") return PASSTHROUGH;
  const redisClient = await getRedisClient().catch(() => null);
  const store = redisClient
    ? new RedisStore({ sendCommand: (...args) => redisClient.sendCommand(args), prefix: `rl:${prefix}:` })
    : undefined;
  return rateLimit({ windowMs: 60 * 1000, limit: max, standardHeaders: true, legacyHeaders: false, store,
    keyGenerator: (req) => req.ip || "unknown",
    message: { error: "Too many attempts, try again in one minute" } });
}

let registerLimiter = PASSTHROUGH, loginLimiter = PASSTHROUGH, forgotLimiter = PASSTHROUGH;
Promise.all([buildLimiter("register", 5), buildLimiter("login", 10), buildLimiter("forgot", 3)])
  .then(([r, l, f]) => { registerLimiter = r; loginLimiter = l; forgotLimiter = f; });

const passwordSchema = z.string().min(8)
  .regex(/[A-Z]/, "Must contain uppercase")
  .regex(/[a-z]/, "Must contain lowercase")
  .regex(/[0-9]/, "Must contain number");

const registerSchema = z.object({
  username: z.string().trim().min(3).max(40),
  email: z.string().trim().email().max(120).transform((e) => e.toLowerCase()),
  password: passwordSchema,
  role: z.enum(["USER", "ADMIN"]).optional(),
  adminInviteCode: z.string().optional(),
});
const loginSchema = z.object({
  email: z.string().trim().email().transform((e) => e.toLowerCase()),
  password: z.string().min(1),
});
const refreshSchema = z.object({ refreshToken: z.string().min(20) });
const forgotPasswordSchema = z.object({
  email: z.string().trim().email().transform((e) => e.toLowerCase()),
});
const resetPasswordSchema = z.object({ token: z.string().min(10), newPassword: passwordSchema });

function userDto(user) {
  return { id: user.id, username: user.username, email: user.email, role: user.role,
    avatarUrl: user.avatarUrl, bio: user.bio, emailVerified: user.emailVerified,
    ghostModeUntil: user.ghostModeUntil, createdAt: user.createdAt };
}

async function issueTokens(user) {
  const accessToken = signAccessToken(user);
  const refreshToken = randomToken();
  const expiresAt = new Date(Date.now() + config.JWT_REFRESH_DAYS * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({ data: { userId: user.id, tokenHash: sha256(refreshToken), expiresAt } });
  return { accessToken, refreshToken, user: userDto(user) };
}

// REGISTER
router.post("/register", (req, res, next) => registerLimiter(req, res, next), validate(registerSchema),
  async (req, res, next) => {
    try {
      const requestedRole = req.body.role || "USER";
      if (requestedRole === "ADMIN") {
        if (!config.ADMIN_INVITE_CODE) { const e = new Error("Admin registration is disabled"); e.status = 403; throw e; }
        if (req.body.adminInviteCode !== config.ADMIN_INVITE_CODE) { const e = new Error("Invalid admin invite code"); e.status = 403; throw e; }
      }
      const verificationToken = randomToken();
      const passwordHash = await bcrypt.hash(req.body.password, 12);
      const user = await prisma.user.create({
        data: { username: req.body.username, email: req.body.email, passwordHash, role: requestedRole,
          emailVerified: false, verificationToken: sha256(verificationToken) },
      });
      await enqueueEmail("verify", { to: user.email, username: user.username, token: verificationToken });
      res.status(201).json({ message: "Registration successful. Check your email to verify your account.", user: userDto(user) });
    } catch (error) { next(error); }
  }
);

// VERIFY EMAIL
router.get("/verify-email", async (req, res, next) => {
  try {
    const { token } = req.query;
    if (!token) { const e = new Error("Token required"); e.status = 400; throw e; }
    const user = await prisma.user.findFirst({ where: { verificationToken: sha256(token), emailVerified: false } });
    if (!user) { const e = new Error("Invalid or expired verification token"); e.status = 400; throw e; }
    await prisma.user.update({ where: { id: user.id }, data: { emailVerified: true, verificationToken: null } });
    await enqueueEmail("welcome", { to: user.email, username: user.username });
    res.json({ message: "Email verified. You can now log in." });
  } catch (error) { next(error); }
});

// LOGIN
router.post("/login", (req, res, next) => loginLimiter(req, res, next), validate(loginSchema),
  async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { email: req.body.email } });
      if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
        const e = new Error("Invalid email or password"); e.status = 401; throw e;
      }
      if (!user.emailVerified) { const e = new Error("Please verify your email before logging in"); e.status = 403; throw e; }
      res.json(await issueTokens(user));
    } catch (error) { next(error); }
  }
);

// REFRESH TOKEN ROTATION
router.post("/refresh", validate(refreshSchema), async (req, res, next) => {
  try {
    const tokenHash = sha256(req.body.refreshToken);
    const saved = await prisma.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });
    if (!saved || saved.revoked || saved.expiresAt <= new Date()) { const e = new Error("Invalid refresh token"); e.status = 401; throw e; }
    await prisma.refreshToken.update({ where: { tokenHash }, data: { revoked: true } });
    res.json(await issueTokens(saved.user));
  } catch (error) { next(error); }
});

// LOGOUT
router.post("/logout", validate(refreshSchema), async (req, res, next) => {
  try {
    await prisma.refreshToken.updateMany({ where: { tokenHash: sha256(req.body.refreshToken) }, data: { revoked: true } });
    res.status(204).send();
  } catch (error) { next(error); }
});

// FORGOT PASSWORD
router.post("/forgot-password", (req, res, next) => forgotLimiter(req, res, next), validate(forgotPasswordSchema),
  async (req, res, next) => {
    try {
      const user = await prisma.user.findUnique({ where: { email: req.body.email } });
      if (user && user.emailVerified) {
        const rawToken = randomToken();
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
        await prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(rawToken), expiresAt } });
        await enqueueEmail("reset", { to: user.email, username: user.username, token: rawToken });
      }
      res.json({ message: "If that account exists, a reset link has been sent." });
    } catch (error) { next(error); }
  }
);

// RESET PASSWORD
router.post("/reset-password", validate(resetPasswordSchema), async (req, res, next) => {
  try {
    const tokenHash = sha256(req.body.token);
    const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });
    if (!record || record.used || record.expiresAt <= new Date()) { const e = new Error("Invalid or expired token"); e.status = 400; throw e; }
    const passwordHash = await bcrypt.hash(req.body.newPassword, 12);
    await prisma.$transaction([
      prisma.passwordResetToken.update({ where: { tokenHash }, data: { used: true } }),
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      prisma.refreshToken.updateMany({ where: { userId: record.userId }, data: { revoked: true } }),
    ]);
    res.json({ message: "Password reset. Please log in." });
  } catch (error) { next(error); }
});

// RESEND VERIFICATION
router.post("/resend-verification", async (req, res, next) => {
  try {
    const email = (req.body.email || "").toLowerCase().trim();
    if (!email) { const e = new Error("Email required"); e.status = 400; throw e; }
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerified) {
      const verificationToken = randomToken();
      await prisma.user.update({ where: { id: user.id }, data: { verificationToken: sha256(verificationToken) } });
      await enqueueEmail("verify", { to: user.email, username: user.username, token: verificationToken });
    }
    res.json({ message: "If your account exists and is unverified, a new link has been sent." });
  } catch (error) { next(error); }
});

module.exports = router;
module.exports.userDto = userDto;
