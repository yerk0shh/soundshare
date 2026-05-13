const fs   = require("fs");
const path = require("path");
const express = require("express");
const multer  = require("multer");
const { z }   = require("zod");
const { prisma }       = require("../db");
const { requireAuth, requireRole } = require("../middleware/auth");
const { validate }     = require("../middleware/validate");
const { toBigIntId }   = require("../utils/bigint");

const router = express.Router();

const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename:    (_req,  file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    cb(null, `artist-${require("crypto").randomUUID()}${ext}`);
  },
});
const upload = multer({ storage: avatarStorage, limits: { fileSize: 10 * 1024 * 1024 } });

const artistSchema = z.object({
  name: z.string().trim().min(1).max(120),
  bio:  z.string().max(500).nullable().optional(),
  userId: z.coerce.bigint().nullable().optional(),
});

function artistDto(a) {
  return {
    id:        a.id,
    name:      a.name,
    avatarUrl: a.avatarUrl || a.user?.avatarUrl || null,
    bio:       a.bio,
    createdAt: a.createdAt,
    trackCount: a._count?.tracks ?? undefined,
    albumCount: a._count?.albums ?? undefined,
    followerCount: a._count?.followers ?? undefined,
    userId: a.userId,
  };
}

async function requireArtistOwner(req, artistId) {
  if (req.user.role === "ADMIN") return;
  const artist = await prisma.artist.findUnique({ where: { id: artistId } });
  if (!artist || artist.userId !== req.user.id) {
    const error = new Error("Forbidden");
    error.status = 403;
    throw error;
  }
}

// GET /api/artists?q=  — список / поиск (для autocomplete тоже)
router.get("/", async (req, res, next) => {
  try {
    const q = String(req.query.q || "").trim();
    const where = q ? { name: { contains: q, mode: "insensitive" } } : {};
    const artists = await prisma.artist.findMany({
      where,
      orderBy: { name: "asc" },
      take: 50,
      include: { user: true, _count: { select: { tracks: true, albums: true, followers: true } } },
    });
    res.json(artists.map(artistDto));
  } catch (e) { next(e); }
});

// GET /api/artists/:id — один артист с треками и альбомами
router.get("/:id(\\d+)", async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    const artist = await prisma.artist.findUniqueOrThrow({
      where: { id },
      include: {
        albums: { orderBy: { createdAt: "desc" } },
        tracks: { orderBy: { createdAt: "desc" } },
        user: true,
        _count: { select: { tracks: true, albums: true, followers: true } },
      },
    });
    res.json({ ...artistDto(artist), albums: artist.albums, tracks: artist.tracks });
  } catch (e) { next(e); }
});

router.get("/me/profile", requireAuth, requireRole("ARTIST", "ADMIN"), async (req, res, next) => {
  try {
    const artist = await prisma.artist.findUniqueOrThrow({
      where: { userId: req.user.id },
      include: { user: true, albums: true, tracks: true, _count: { select: { tracks: true, albums: true, followers: true } } },
    });
    res.json({ ...artistDto(artist), albums: artist.albums, tracks: artist.tracks });
  } catch (e) { next(e); }
});

// POST /api/artists — создать (ADMIN)
router.post("/", requireAuth, requireRole("ADMIN"), validate(artistSchema), async (req, res, next) => {
  try {
    const existing = await prisma.artist.findUnique({ where: { name: req.body.name } });
    if (existing) return res.json(artistDto({ ...existing, _count: { tracks: 0 } }));
    const boundUser = req.body.userId ? await prisma.user.findUnique({ where: { id: req.body.userId } }) : null;
    const artist = await prisma.artist.create({
      data: {
        name: req.body.name,
        bio: req.body.bio,
        userId: req.body.userId || null,
        avatarUrl: boundUser?.avatarUrl || null,
      },
      include: { user: true },
    });
    if (req.body.userId) await prisma.user.update({ where: { id: req.body.userId }, data: { role: "ARTIST" } });
    res.status(201).json(artistDto({ ...artist, _count: { tracks: 0, albums: 0, followers: 0 } }));
  } catch (e) { next(e); }
});

// PUT /api/artists/:id — обновить имя/bio (ADMIN)
router.put("/:id(\\d+)", requireAuth, requireRole("ADMIN", "ARTIST"), validate(artistSchema), async (req, res, next) => {
  try {
    await requireArtistOwner(req, toBigIntId(req.params.id));
    const artist = await prisma.artist.update({
      where: { id: toBigIntId(req.params.id) },
      data:  { name: req.body.name, bio: req.body.bio, userId: req.user.role === "ADMIN" ? req.body.userId : undefined },
      include: { _count: { select: { tracks: true, albums: true, followers: true } } },
    });
    res.json(artistDto(artist));
  } catch (e) { next(e); }
});

// POST /api/artists/:id/avatar — загрузить аватарку (ADMIN)
router.post("/:id(\\d+)/avatar", requireAuth, requireRole("ADMIN", "ARTIST"), upload.single("avatar"), async (req, res, next) => {
  try {
    await requireArtistOwner(req, toBigIntId(req.params.id));
    if (!req.file || !req.file.mimetype.startsWith("image/")) {
      const e = new Error("File must be an image"); e.status = 400; throw e;
    }
    const artist = await prisma.artist.update({
      where: { id: toBigIntId(req.params.id) },
      data:  { avatarUrl: `/files/${req.file.filename}` },
      include: { _count: { select: { tracks: true, albums: true, followers: true } } },
    });
    res.json(artistDto(artist));
  } catch (e) { next(e); }
});

router.post("/:id(\\d+)/follow", requireAuth, async (req, res, next) => {
  try {
    const artistId = toBigIntId(req.params.id);
    await prisma.artist.findUniqueOrThrow({ where: { id: artistId } });
    await prisma.artistFollow.create({ data: { userId: req.user.id, artistId } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.delete("/:id(\\d+)/follow", requireAuth, async (req, res, next) => {
  try {
    await prisma.artistFollow.deleteMany({ where: { userId: req.user.id, artistId: toBigIntId(req.params.id) } });
    res.status(204).send();
  } catch (e) { next(e); }
});

// DELETE /api/artists/:id (ADMIN)
router.delete("/:id(\\d+)", requireAuth, requireRole("ADMIN"), async (req, res, next) => {
  try {
    await prisma.artist.delete({ where: { id: toBigIntId(req.params.id) } });
    res.status(204).send();
  } catch (e) { next(e); }
});

module.exports = router;
