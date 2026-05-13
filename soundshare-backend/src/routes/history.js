const express = require("express");
const { z } = require("zod");
const { prisma } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");

const router = express.Router();
router.use(requireAuth);

const playSchema = z.object({ trackId: z.coerce.bigint() });

// POST /api/history/play — record a play (ghost mode aware)
router.post("/play", validate(playSchema), async (req, res, next) => {
  try {
    await prisma.track.findUniqueOrThrow({ where: { id: req.body.trackId } });

    // Ghost mode: if active, don't record in history (won't show on friends' feeds)
    const user = await prisma.user.findUnique({ where: { id: req.user.id }, select: { ghostModeUntil: true } });
    if (user?.ghostModeUntil && user.ghostModeUntil > new Date()) {
      return res.status(204).send(); // silently skip
    }

    // COMPLEXITY_REQ_7: 30-second dedup guard
    const thirtySecondsAgo = new Date(Date.now() - 30 * 1000);
    const recentPlay = await prisma.listeningHistory.findFirst({
      where: { userId: req.user.id, trackId: req.body.trackId, playedAt: { gte: thirtySecondsAgo } },
    });

    if (!recentPlay) {
      await prisma.listeningHistory.create({ data: { userId: req.user.id, trackId: req.body.trackId } });
    }

    res.status(204).send();
  } catch (error) { next(error); }
});

// GET /api/history/stats
router.get("/stats", async (req, res, next) => {
  try {
    const recentRows = await prisma.listeningHistory.findMany({
      where: { userId: req.user.id },
      include: { track: true },
      orderBy: { playedAt: "desc" },
      take: 10,
    });

    const grouped = await prisma.listeningHistory.groupBy({
      by: ["trackId"],
      where: { userId: req.user.id },
      _count: { trackId: true },
      orderBy: { _count: { trackId: "desc" } },
      take: 10,
    });

    const topTrackIds = grouped.map((g) => g.trackId);
    // N+1 FIX: single query using include in groupBy result via findMany
    const topTracksData = await prisma.track.findMany({ where: { id: { in: topTrackIds } } });

    const topTracks = grouped.map((g) => {
      const track = topTracksData.find((t) => t.id === g.trackId);
      return { trackId: g.trackId.toString(), title: track?.title || "Unknown", artist: track?.artist || "", coverUrl: track?.coverUrl || null, count: g._count.trackId };
    });

    res.json({
      recent: recentRows.map((row) => ({ id: row.id.toString(), trackId: row.trackId.toString(), title: row.track.title, artist: row.track.artist, coverUrl: row.track.coverUrl, playedAt: row.playedAt })),
      topTracks,
      totalPlays: await prisma.listeningHistory.count({ where: { userId: req.user.id } }),
    });
  } catch (error) { next(error); }
});

module.exports = router;
