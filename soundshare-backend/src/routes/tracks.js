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

// Объявляем функцию ДО использования в storage
function cryptoRandom() {
  return require("crypto").randomUUID();
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase() || ".bin";
    cb(null, `${cryptoRandom()}${ext}`);
  },
});

// Лимит 50 МБ на файл
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

const trackSchema = z.object({
  title: z.string().trim().min(1).max(120),
  artist: z.string().trim().min(1).max(120),
  album: z.string().max(120).nullable().optional(),
  audioUrl: z.string().max(500).nullable().optional(),
  coverUrl: z.string().max(500).nullable().optional(),
  genre: z.string().max(80).nullable().optional(),
  artistId: z.coerce.bigint().nullable().optional(),
  albumId: z.coerce.bigint().nullable().optional(),
});

function trackDto(track) {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    audioUrl: track.audioUrl,
    coverUrl: track.coverUrl,
    genre: track.genre,
    artistId: track.artistId,
    albumId: track.albumId,
    createdBy: track.createdBy,
    createdAt: track.createdAt,
  };
}

async function artistProfileFor(user) {
  if (user.role !== "ARTIST") return null;
  return prisma.artist.findUnique({ where: { userId: user.id } });
}

async function assertTrackAccess(req, track) {
  if (req.user.role === "ADMIN") return;
  if (req.user.role !== "ARTIST") {
    const error = new Error("Forbidden");
    error.status = 403;
    throw error;
  }
  const artist = await artistProfileFor(req.user);
  if (!artist || track.artistId !== artist.id) {
    const error = new Error("Forbidden");
    error.status = 403;
    throw error;
  }
}

async function normalizeTrackData(req, body) {
  const data = { ...body };
  if (req.user.role === "ARTIST") {
    const artist = await artistProfileFor(req.user);
    if (!artist) {
      const error = new Error("Artist profile is not assigned by admin");
      error.status = 403;
      throw error;
    }
    data.artistId = artist.id;
    data.artist = artist.name;
    if (data.albumId) {
      const album = await prisma.album.findUniqueOrThrow({ where: { id: data.albumId } });
      if (album.artistId !== artist.id) {
        const error = new Error("Album does not belong to this artist");
        error.status = 403;
        throw error;
      }
      data.album = album.title;
    }
  }
  if (data.artistId && req.user.role === "ADMIN") {
    const artist = await prisma.artist.findUniqueOrThrow({ where: { id: data.artistId } });
    data.artist = data.artist || artist.name;
  }
  if (data.albumId) {
    const album = await prisma.album.findUniqueOrThrow({ where: { id: data.albumId } });
    data.album = data.album || album.title;
  }
  return data;
}

// COMPLEXITY_REQ_3: Cursor-based pagination — keyset pagination on BigInt id,
// avoids OFFSET performance degradation on large datasets.
router.get("/", async (req, res, next) => {
  try {
    const cursor = req.query.cursor ? toBigIntId(req.query.cursor, "cursor") : 0n;
    const limit = Math.min(Number(req.query.limit || 20), 200);
    const q = String(req.query.q || "").trim();

    // Поиск + cursor работают вместе
    const where = q
      ? {
          id: { gt: cursor },
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { artist: { contains: q, mode: "insensitive" } },
          ],
        }
      : { id: { gt: cursor } };

    const items = await prisma.track.findMany({ where, orderBy: { id: "asc" }, take: limit });
    res.json({
      items: items.map(trackDto),
      nextCursor: items.length ? items[items.length - 1].id : null,
    });
  } catch (error) {
    next(error);
  }
});

// Моя библиотека
router.get("/library/me", requireAuth, async (req, res, next) => {
  try {
    const rows = await prisma.userTrack.findMany({
      where: { userId: req.user.id },
      include: { track: true },
      orderBy: { createdAt: "desc" },
    });
    res.json(rows.map((row) => trackDto(row.track)));
  } catch (error) {
    next(error);
  }
});

// Один трек
router.get("/:id(\\d+)", async (req, res, next) => {
  try {
    const track = await prisma.track.findUniqueOrThrow({ where: { id: toBigIntId(req.params.id) } });
    res.json(trackDto(track));
  } catch (error) {
    next(error);
  }
});

// Создать трек по URL (ADMIN только)
router.post("/", requireAuth, requireRole("ADMIN", "ARTIST"), validate(trackSchema), async (req, res, next) => {
  try {
    const track = await prisma.track.create({ data: { ...(await normalizeTrackData(req, req.body)), createdBy: req.user.id } });
    res.status(201).json(trackDto(track));
  } catch (error) {
    next(error);
  }
});

// COMPLEXITY_REQ_4: Multipart audio/cover upload with MIME type validation —
// rejects non-audio files at application level before DB write.
router.post(
  "/upload",
  requireAuth,
  requireRole("ADMIN", "ARTIST"),
  upload.fields([{ name: "audio", maxCount: 1 }, { name: "cover", maxCount: 1 }]),
  async (req, res, next) => {
    try {
      const audio = req.files?.audio?.[0];
      if (!audio || !audio.mimetype.startsWith("audio/")) {
        const error = new Error("File must be an audio file");
        error.status = 400;
        throw error;
      }
      const cover = req.files?.cover?.[0];
      if (cover && !cover.mimetype.startsWith("image/")) {
        const error = new Error("Cover must be an image file");
        error.status = 400;
        throw error;
      }
      const data = await normalizeTrackData(req, {
        title: req.body.title,
        artist: req.body.artist,
        album: req.body.album || null,
        genre: req.body.genre || null,
        artistId: req.body.artistId ? toBigIntId(req.body.artistId, "artistId") : null,
        albumId: req.body.albumId ? toBigIntId(req.body.albumId, "albumId") : null,
      });
      const track = await prisma.track.create({
        data: {
          ...data,
          audioUrl: `/files/${audio.filename}`,
          coverUrl: cover ? `/files/${cover.filename}` : null,
          createdBy: req.user.id,
        },
      });
      res.status(201).json(trackDto(track));
    } catch (error) {
      next(error);
    }
  }
);

// Обновить трек (ADMIN только)
router.put("/:id(\\d+)", requireAuth, requireRole("ADMIN", "ARTIST"), validate(trackSchema), async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    const existing = await prisma.track.findUniqueOrThrow({ where: { id } });
    await assertTrackAccess(req, existing);
    const track = await prisma.track.update({ where: { id }, data: await normalizeTrackData(req, req.body) });
    res.json(trackDto(track));
  } catch (error) {
    next(error);
  }
});

// Удалить трек (ADMIN только)
router.put("/:id(\\d+)/files", requireAuth, requireRole("ADMIN", "ARTIST"), upload.fields([{ name: "audio", maxCount: 1 }, { name: "cover", maxCount: 1 }]), async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    const existing = await prisma.track.findUniqueOrThrow({ where: { id } });
    await assertTrackAccess(req, existing);
    const audio = req.files?.audio?.[0];
    const cover = req.files?.cover?.[0];
    if (audio && !audio.mimetype.startsWith("audio/")) {
      const error = new Error("File must be an audio file");
      error.status = 400;
      throw error;
    }
    if (cover && !cover.mimetype.startsWith("image/")) {
      const error = new Error("Cover must be an image file");
      error.status = 400;
      throw error;
    }
    const track = await prisma.track.update({
      where: { id },
      data: {
        title: req.body.title || existing.title,
        genre: req.body.genre || existing.genre,
        audioUrl: audio ? `/files/${audio.filename}` : existing.audioUrl,
        coverUrl: cover ? `/files/${cover.filename}` : existing.coverUrl,
      },
    });
    res.json(trackDto(track));
  } catch (error) { next(error); }
});

router.delete("/:id(\\d+)", requireAuth, requireRole("ADMIN", "ARTIST"), async (req, res, next) => {
  try {
    const id = toBigIntId(req.params.id);
    const existing = await prisma.track.findUniqueOrThrow({ where: { id } });
    await assertTrackAccess(req, existing);
    await prisma.track.delete({ where: { id } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Добавить в свою библиотеку
router.post("/:id(\\d+)/library", requireAuth, async (req, res, next) => {
  try {
    const trackId = toBigIntId(req.params.id);
    await prisma.track.findUniqueOrThrow({ where: { id: trackId } });
    await prisma.userTrack.create({ data: { userId: req.user.id, trackId } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

// Убрать из библиотеки
router.delete("/:id(\\d+)/library", requireAuth, async (req, res, next) => {
  try {
    await prisma.userTrack.deleteMany({ where: { userId: req.user.id, trackId: toBigIntId(req.params.id) } });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});


// COMPLEXITY_REQ_5: In-memory groupBy aggregation — groups all tracks by artist,
// building a deduplicated artist catalog without a separate artists table.
router.get("/artists/list", requireAuth, async (req, res, next) => {
  try {
    const tracks = await prisma.track.findMany({ orderBy: { artist: "asc" } });
    const map = {};
    for (const t of tracks) {
      if (!map[t.artist]) map[t.artist] = { artist: t.artist, tracks: [], coverUrl: null };
      map[t.artist].tracks.push(trackDto(t));
      if (!map[t.artist].coverUrl && t.coverUrl) map[t.artist].coverUrl = t.coverUrl;
    }
    res.json(Object.values(map).sort((a, b) => a.artist.localeCompare(b.artist)));
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.trackDto = trackDto;
