const fs   = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const multer  = require("multer");
const { z }   = require("zod");
const { prisma }     = require("../db");
const { requireAuth } = require("../middleware/auth");
const { validate }   = require("../middleware/validate");
const { toBigIntId } = require("../utils/bigint");

const router = express.Router();
router.use(requireAuth);

// ── multer for cover images ────────────────────────────────────────────────
const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const coverStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename:    (_req,  file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    cb(null, `cover-${crypto.randomUUID()}${ext}`);
  },
});
const uploadCover = multer({ storage: coverStorage, limits: { fileSize: 10 * 1024 * 1024 } });

// ── schemas ────────────────────────────────────────────────────────────────
const playlistSchema = z.object({
  name:     z.string().trim().min(1).max(80),
  coverUrl: z.string().max(500).nullable().optional(),
});
const linkSchema = z.object({ trackId: z.coerce.bigint() });

// ── helpers ────────────────────────────────────────────────────────────────
async function ownedPlaylist(id, userId) {
  const pl = await prisma.playlist.findFirst({ where: { id, userId }, include: { tracks: true } });
  if (!pl) { const e = new Error("Playlist not found"); e.status = 404; throw e; }
  return pl;
}

function playlistDto(pl) {
  return { id: pl.id, name: pl.name, coverUrl: pl.coverUrl, trackIds: (pl.tracks || []).map((t) => t.trackId) };
}

// ── routes ─────────────────────────────────────────────────────────────────

// Create with JSON body
router.post("/", validate(playlistSchema), async (req, res, next) => {
  try {
    const pl = await prisma.playlist.create({ data: { ...req.body, userId: req.user.id }, include: { tracks: true } });
    res.status(201).json(playlistDto(pl));
  } catch (e) { next(e); }
});

// Create with file cover upload
router.post("/with-cover", uploadCover.single("cover"), async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    if (!name) { const e = new Error("name is required"); e.status = 422; throw e; }
    const coverUrl = req.file ? `/files/${req.file.filename}` : null;
    const pl = await prisma.playlist.create({ data: { name, coverUrl, userId: req.user.id }, include: { tracks: true } });
    res.status(201).json(playlistDto(pl));
  } catch (e) { next(e); }
});

router.get("/", async (req, res, next) => {
  try {
    const pls = await prisma.playlist.findMany({ where: { userId: req.user.id }, include: { tracks: true }, orderBy: { createdAt: "desc" } });
    res.json(pls.map(playlistDto));
  } catch (e) { next(e); }
});

router.get("/:id", async (req, res, next) => {
  try {
    res.json(playlistDto(await ownedPlaylist(toBigIntId(req.params.id), req.user.id)));
  } catch (e) { next(e); }
});

router.put("/:id", validate(playlistSchema), async (req, res, next) => {
  try {
    await ownedPlaylist(toBigIntId(req.params.id), req.user.id);
    const pl = await prisma.playlist.update({ where: { id: toBigIntId(req.params.id) }, data: req.body, include: { tracks: true } });
    res.json(playlistDto(pl));
  } catch (e) { next(e); }
});

// Update cover via file upload
router.post("/:id/cover", uploadCover.single("cover"), async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    await ownedPlaylist(id, req.user.id);
    const data = {};
    const name = String(req.body.name || "").trim();
    if (name) data.name = name;
    if (req.file) data.coverUrl = `/files/${req.file.filename}`;
    const pl = await prisma.playlist.update({ where: { id }, data, include: { tracks: true } });
    res.json(playlistDto(pl));
  } catch (e) { next(e); }
});

router.delete("/:id", async (req, res, next) => {
  try {
    await ownedPlaylist(toBigIntId(req.params.id), req.user.id);
    await prisma.playlist.delete({ where: { id: toBigIntId(req.params.id) } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.post("/:id/tracks", validate(linkSchema), async (req, res, next) => {
  try {
    const pl = await ownedPlaylist(toBigIntId(req.params.id), req.user.id);
    await prisma.track.findUniqueOrThrow({ where: { id: req.body.trackId } });
    await prisma.playlistTrack.create({ data: { playlistId: pl.id, trackId: req.body.trackId } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.delete("/:id/tracks/:trackId", async (req, res, next) => {
  try {
    await ownedPlaylist(toBigIntId(req.params.id), req.user.id);
    const link = await prisma.playlistTrack.findFirstOrThrow({
      where: { playlistId: toBigIntId(req.params.id), trackId: toBigIntId(req.params.trackId, "trackId") },
    });
    await prisma.playlistTrack.delete({ where: { id: link.id } });
    res.status(204).send();
  } catch (e) { next(e); }
});

module.exports = router;
