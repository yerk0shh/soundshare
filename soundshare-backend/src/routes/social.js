const express = require("express");
const { z } = require("zod");
const { prisma } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { toBigIntId } = require("../utils/bigint");
const { userDto } = require("./auth");

const router = express.Router();
router.use(requireAuth);

// ── Suggestions (BUG FIX: removed role:"USER" filter so ARTISTs show too) ──
router.get("/suggestions", async (req, res, next) => {
  try {
    const followed = await prisma.follow.findMany({ where: { followerId: req.user.id }, select: { followingId: true } });
    const blocks = await prisma.block.findMany({
      where: { OR: [{ blockerId: req.user.id }, { blockedId: req.user.id }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = blocks.map((b) => (b.blockerId === req.user.id ? b.blockedId : b.blockerId));
    const excludeIds = [req.user.id, ...followed.map((f) => f.followingId), ...blockedIds];
    // FIX: removed role: "USER" filter — artists should appear in suggestions
    const users = await prisma.user.findMany({
      where: { id: { notIn: excludeIds } },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    res.json(users.map(userDto));
  } catch (e) { next(e); }
});

// ── Follow ──
router.post("/follow/:userId", async (req, res, next) => {
  try {
    const targetId = toBigIntId(req.params.userId, "userId");
    if (targetId === req.user.id) { const e = new Error("Cannot follow yourself"); e.status = 409; throw e; }
    // Check not blocked
    const block = await prisma.block.findFirst({
      where: { OR: [{ blockerId: req.user.id, blockedId: targetId }, { blockerId: targetId, blockedId: req.user.id }] },
    });
    if (block) { const e = new Error("Cannot follow this user"); e.status = 403; throw e; }
    await prisma.user.findUniqueOrThrow({ where: { id: targetId } });
    await prisma.follow.create({ data: { followerId: req.user.id, followingId: targetId } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.delete("/follow/:userId", async (req, res, next) => {
  try {
    const follow = await prisma.follow.findFirstOrThrow({ where: { followerId: req.user.id, followingId: toBigIntId(req.params.userId, "userId") } });
    await prisma.follow.delete({ where: { id: follow.id } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.get("/following", async (req, res, next) => {
  try {
    const rows = await prisma.follow.findMany({ where: { followerId: req.user.id }, include: { following: true } });
    res.json(rows.map((r) => ({ id: r.following.id, username: r.following.username, avatarUrl: r.following.avatarUrl, bio: r.following.bio })));
  } catch (e) { next(e); }
});

// ── Activity feed (BUG FIX: added cursor pagination + ghost mode filter) ──
router.get("/activity", async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const cursor = req.query.cursor ? toBigIntId(req.query.cursor, "cursor") : undefined;

    const rows = await prisma.follow.findMany({ where: { followerId: req.user.id }, select: { followingId: true } });
    const followedIds = rows.map((r) => r.followingId);

    const now = new Date();
    const history = await prisma.listeningHistory.findMany({
      where: {
        userId: { in: followedIds },
        // Ghost mode: skip entries where user's ghostModeUntil > now
        user: { ghostModeUntil: { lte: now } },
        ...(cursor ? { id: { lt: cursor } } : {}),
      },
      include: { user: true, track: { include: { reactions: { where: { userId: req.user.id }, take: 1 } } } },
      orderBy: { id: "desc" },
      take: limit,
    });

    const nextCursor = history.length === limit ? history[history.length - 1].id : null;

    res.json({
      items: history.map((item) => ({
        id: item.id,
        username: item.user.username,
        avatarUrl: item.user.avatarUrl,
        trackId: item.track.id,
        title: item.track.title,
        artist: item.track.artist,
        audioUrl: item.track.audioUrl,
        coverUrl: item.track.coverUrl,
        playedAt: item.playedAt,
        myReaction: item.track.reactions[0]?.emoji || null,
      })),
      nextCursor,
    });
  } catch (e) { next(e); }
});

// ── Reactions on tracks ──
const reactionSchema = z.object({ emoji: z.string().min(1).max(10) });

router.post("/activity/:trackId/react", validate(reactionSchema), async (req, res, next) => {
  try {
    const trackId = toBigIntId(req.params.trackId, "trackId");
    await prisma.track.findUniqueOrThrow({ where: { id: trackId } });
    const reaction = await prisma.reaction.upsert({
      where: { userId_trackId: { userId: req.user.id, trackId } },
      create: { userId: req.user.id, trackId, emoji: req.body.emoji },
      update: { emoji: req.body.emoji },
    });
    res.json({ trackId: reaction.trackId, emoji: reaction.emoji });
  } catch (e) { next(e); }
});

router.delete("/activity/:trackId/react", async (req, res, next) => {
  try {
    const trackId = toBigIntId(req.params.trackId, "trackId");
    await prisma.reaction.deleteMany({ where: { userId: req.user.id, trackId } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.get("/activity/:trackId/reactions", async (req, res, next) => {
  try {
    const trackId = toBigIntId(req.params.trackId, "trackId");
    const reactions = await prisma.reaction.findMany({
      where: { trackId },
      include: { user: { select: { username: true, avatarUrl: true } } },
    });
    res.json(reactions.map((r) => ({ username: r.user.username, avatarUrl: r.user.avatarUrl, emoji: r.emoji })));
  } catch (e) { next(e); }
});

// ── Music taste compatibility ──
router.get("/compatibility/:userId", async (req, res, next) => {
  try {
    const targetId = toBigIntId(req.params.userId, "userId");
    await prisma.user.findUniqueOrThrow({ where: { id: targetId } });

    const [myHistory, theirHistory] = await Promise.all([
      prisma.listeningHistory.groupBy({ by: ["trackId"], where: { userId: req.user.id }, _count: { trackId: true }, orderBy: { _count: { trackId: "desc" } }, take: 50 }),
      prisma.listeningHistory.groupBy({ by: ["trackId"], where: { userId: targetId }, _count: { trackId: true }, orderBy: { _count: { trackId: "desc" } }, take: 50 }),
    ]);

    // Get top artists for both
    const myTrackIds = myHistory.map((h) => h.trackId);
    const theirTrackIds = theirHistory.map((h) => h.trackId);
    const allTrackIds = [...new Set([...myTrackIds, ...theirTrackIds])];
    const tracks = await prisma.track.findMany({ where: { id: { in: allTrackIds } }, select: { id: true, artist: true } });

    const artistFor = (id) => tracks.find((t) => t.id === id)?.artist || "";
    const myArtists = new Set(myTrackIds.map(artistFor).filter(Boolean));
    const theirArtists = new Set(theirTrackIds.map(artistFor).filter(Boolean));
    const intersection = [...myArtists].filter((a) => theirArtists.has(a));
    const union = new Set([...myArtists, ...theirArtists]);

    const compatibility = union.size > 0 ? Math.round((intersection.length / union.size) * 100) : 0;
    res.json({ compatibility, sharedArtists: intersection.slice(0, 5), totalMyArtists: myArtists.size, totalTheirArtists: theirArtists.size });
  } catch (e) { next(e); }
});

// ── Block / Unblock ──
router.post("/block/:userId", async (req, res, next) => {
  try {
    const blockedId = toBigIntId(req.params.userId, "userId");
    if (blockedId === req.user.id) { const e = new Error("Cannot block yourself"); e.status = 409; throw e; }
    await prisma.user.findUniqueOrThrow({ where: { id: blockedId } });
    // Also unfollow both directions
    await prisma.follow.deleteMany({ where: { OR: [{ followerId: req.user.id, followingId: blockedId }, { followerId: blockedId, followingId: req.user.id }] } });
    await prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: req.user.id, blockedId } },
      create: { blockerId: req.user.id, blockedId },
      update: {},
    });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.delete("/block/:userId", async (req, res, next) => {
  try {
    const blockedId = toBigIntId(req.params.userId, "userId");
    await prisma.block.deleteMany({ where: { blockerId: req.user.id, blockedId } });
    res.status(204).send();
  } catch (e) { next(e); }
});

router.get("/blocks", async (req, res, next) => {
  try {
    const blocks = await prisma.block.findMany({
      where: { blockerId: req.user.id },
      include: { blocked: { select: { id: true, username: true, avatarUrl: true } } },
    });
    res.json(blocks.map((b) => b.blocked));
  } catch (e) { next(e); }
});

module.exports = router;
