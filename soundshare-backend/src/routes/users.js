const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const { z } = require("zod");
const { prisma } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { toBigIntId } = require("../utils/bigint");
const { userDto } = require("./auth");

const router = express.Router();

const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    cb(null, `avatar-${require("crypto").randomUUID()}${ext}`);
  },
});

const uploadAvatar = multer({
  storage: avatarStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

const updateProfileSchema = z.object({
  username: z.string().trim().min(3).max(40),
  email: z.string().trim().email().max(120).transform((e) => e.toLowerCase()),
  bio: z.string().max(300).nullable().optional(),
});

const changeRoleSchema = z.object({
  role: z.enum(["USER", "ADMIN", "ARTIST"]),
  artistName: z.string().trim().min(1).max(120).optional(),
  bio: z.string().max(500).nullable().optional(),
});

router.get("/me", requireAuth, (req, res) => {
  res.json(userDto(req.user));
});

router.put("/me", requireAuth, validate(updateProfileSchema), async (req, res, next) => {
  try {
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { username: req.body.username, email: req.body.email, bio: req.body.bio },
    });
    res.json(userDto(updated));
  } catch (error) {
    next(error);
  }
});

router.post("/me/avatar", requireAuth, uploadAvatar.single("avatar"), async (req, res, next) => {
  try {
    if (!req.file || !req.file.mimetype.startsWith("image/")) {
      const error = new Error("File must be an image");
      error.status = 400;
      throw error;
    }
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { avatarUrl: `/files/${req.file.filename}` },
    });
    res.json(userDto(updated));
  } catch (error) {
    next(error);
  }
});

router.get("/", requireAuth, requireRole("ADMIN"), async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({ orderBy: { createdAt: "desc" } });
    res.json(users.map(userDto));
  } catch (error) {
    next(error);
  }
});

router.get("/:id", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: toBigIntId(req.params.id) } });
    res.json(userDto(user));
  } catch (error) {
    next(error);
  }
});

router.patch("/:id/role", requireAuth, requireRole("ADMIN"), validate(changeRoleSchema), async (req, res, next) => {
  try {
    const userId = toBigIntId(req.params.id);
    // Prevent admin from changing their own role
    if (userId === req.user.id) {
      const e = new Error("You cannot change your own role");
      e.status = 403;
      throw e;
    }
    const updated = await prisma.user.update({ where: { id: userId }, data: { role: req.body.role } });
    if (req.body.role === "ARTIST") {
      const existing = await prisma.artist.findUnique({ where: { userId } });
      if (!existing) {
        await prisma.artist.create({
          data: {
            userId,
            name: req.body.artistName || updated.username,
            bio: req.body.bio || updated.bio || null,
            avatarUrl: updated.avatarUrl || null,
          },
        });
      }
    }
    res.json(userDto(updated));
  } catch (error) {
    next(error);
  }
});

// Delete user — first nullify track creator to avoid FK constraint
router.delete("/:id", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    const userId = toBigIntId(req.params.id);
    // Prevent admin from deleting themselves
    if (userId === req.user.id) {
      const e = new Error("You cannot delete your own account");
      e.status = 403;
      throw e;
    }
    await prisma.track.updateMany({ where: { createdBy: userId }, data: { createdBy: null } });
    await prisma.user.delete({ where: { id: userId } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

module.exports = router;

// ── Ghost Mode ──
router.patch("/me/ghost-mode", requireAuth, async (req, res, next) => {
  try {
    const enable = req.body.enable !== false; // default true
    const ghostModeUntil = enable ? new Date(Date.now() + 60 * 60 * 1000) : null; // 1 hour or disable
    const updated = await prisma.user.update({ where: { id: req.user.id }, data: { ghostModeUntil } });
    const { userDto } = require("./auth");
    res.json({ ...userDto(updated), ghostModeUntil: updated.ghostModeUntil });
  } catch (error) { next(error); }
});

// ── Weekly Recap ──
router.get("/me/recap", requireAuth, async (req, res, next) => {
  try {
    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    weekStart.setHours(0, 0, 0, 0);

    const recap = await prisma.weeklyRecap.findUnique({
      where: { userId_weekStart: { userId: req.user.id, weekStart } },
    });

    if (!recap) {
      // Generate on-demand if not yet computed
      const { generateWeeklyRecap } = require("../workers/recapWorker");
      const data = await generateWeeklyRecap(req.user.id);
      return res.json({ weekStart, ...data });
    }

    res.json({ weekStart: recap.weekStart, topTracks: recap.topTracks, topArtists: recap.topArtists, totalPlays: recap.totalPlays });
  } catch (error) { next(error); }
});
