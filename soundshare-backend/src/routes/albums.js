const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const { z } = require("zod");
const { prisma } = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { toBigIntId } = require("../utils/bigint");

const router = express.Router();
const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `album-${require("crypto").randomUUID()}${path.extname(file.originalname || ".jpg")}`),
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

const albumSchema = z.object({
  title: z.string().trim().min(1).max(120),
  artistId: z.coerce.bigint(),
  coverUrl: z.string().max(500).nullable().optional(),
});

function albumDto(album) {
  return {
    id: album.id,
    title: album.title,
    artistId: album.artistId,
    artist: album.artist ? { id: album.artist.id, name: album.artist.name, avatarUrl: album.artist.avatarUrl } : undefined,
    coverUrl: album.coverUrl,
    createdAt: album.createdAt,
    tracks: album.tracks || undefined,
    trackCount: album._count?.tracks,
  };
}

async function assertAlbumAccess(req, artistId) {
  if (req.user.role === "ADMIN") return;
  const artist = await prisma.artist.findUnique({ where: { id: artistId } });
  if (!artist || artist.userId !== req.user.id) {
    const error = new Error("Forbidden");
    error.status = 403;
    throw error;
  }
}

router.get("/", async (req, res, next) => {
  try {
    const where = req.query.artistId ? { artistId: toBigIntId(req.query.artistId, "artistId") } : {};
    const albums = await prisma.album.findMany({
      where,
      include: { artist: true, _count: { select: { tracks: true } } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Number(req.query.limit || 50), 200),
    });
    res.json(albums.map(albumDto));
  } catch (e) { next(e); }
});

router.get("/:id(\\d+)", async (req, res, next) => {
  try {
    const album = await prisma.album.findUniqueOrThrow({
      where: { id: toBigIntId(req.params.id) },
      include: { artist: true, tracks: { orderBy: { createdAt: "desc" } }, _count: { select: { tracks: true } } },
    });
    res.json(albumDto(album));
  } catch (e) { next(e); }
});

router.post("/", requireAuth, requireRole("ADMIN", "ARTIST"), validate(albumSchema), async (req, res, next) => {
  try {
    await assertAlbumAccess(req, req.body.artistId);
    const album = await prisma.album.create({
      data: req.body,
      include: { artist: true, _count: { select: { tracks: true } } },
    });
    res.status(201).json(albumDto(album));
  } catch (e) { next(e); }
});

router.post("/upload", requireAuth, requireRole("ADMIN", "ARTIST"), upload.single("cover"), async (req, res, next) => {
  try {
    const artistId = toBigIntId(req.body.artistId, "artistId");
    await assertAlbumAccess(req, artistId);
    if (req.file && !req.file.mimetype.startsWith("image/")) {
      const error = new Error("Cover must be an image file");
      error.status = 400;
      throw error;
    }
    const album = await prisma.album.create({
      data: { title: req.body.title, artistId, coverUrl: req.file ? `/files/${req.file.filename}` : null },
      include: { artist: true, _count: { select: { tracks: true } } },
    });
    res.status(201).json(albumDto(album));
  } catch (e) { next(e); }
});

router.put("/:id(\\d+)", requireAuth, requireRole("ADMIN", "ARTIST"), validate(albumSchema), async (req, res, next) => {
  try {
    await assertAlbumAccess(req, req.body.artistId);
    const album = await prisma.album.update({
      where: { id: toBigIntId(req.params.id) },
      data: req.body,
      include: { artist: true, _count: { select: { tracks: true } } },
    });
    res.json(albumDto(album));
  } catch (e) { next(e); }
});

router.put("/:id(\\d+)/cover", requireAuth, requireRole("ADMIN", "ARTIST"), upload.single("cover"), async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    const existing = await prisma.album.findUniqueOrThrow({ where: { id } });
    await assertAlbumAccess(req, existing.artistId);
    if (!req.file || !req.file.mimetype.startsWith("image/")) {
      const error = new Error("Cover must be an image file");
      error.status = 400;
      throw error;
    }
    const album = await prisma.album.update({
      where: { id },
      data: { coverUrl: `/files/${req.file.filename}` },
      include: { artist: true, _count: { select: { tracks: true } } },
    });
    res.json(albumDto(album));
  } catch (e) { next(e); }
});

router.delete("/:id(\\d+)", requireAuth, requireRole("ADMIN", "ARTIST"), async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    const existing = await prisma.album.findUniqueOrThrow({ where: { id } });
    await assertAlbumAccess(req, existing.artistId);
    await prisma.album.delete({ where: { id } });
    res.status(204).send();
  } catch (e) { next(e); }
});

module.exports = router;
