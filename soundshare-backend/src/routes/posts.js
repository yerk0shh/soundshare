const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const { z } = require("zod");
const { prisma } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { validate } = require("../middleware/validate");
const { toBigIntId } = require("../utils/bigint");

const router = express.Router();
const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => cb(null, `post-${require("crypto").randomUUID()}${path.extname(file.originalname || ".jpg")}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
});

const postSchema = z.object({
  content: z.string().trim().min(1).max(500),
  imageUrl: z.string().max(500).nullable().optional(),
  trackId: z.coerce.bigint().nullable().optional(),
});
const commentSchema = z.object({ content: z.string().trim().min(1).max(300) });

function trackSnippet(track) {
  return track ? { id: track.id, title: track.title, artist: track.artist, audioUrl: track.audioUrl, coverUrl: track.coverUrl } : null;
}
function commentDto(comment) {
  return { id: comment.id, postId: comment.postId, content: comment.content, username: comment.user.username, userId: (comment.userId || comment.user.id).toString() };
}
function postDto(post) {
  return { id: post.id, content: post.content, imageUrl: post.imageUrl, username: post.user.username, avatarUrl: post.user.avatarUrl,
    userId: (post.userId || post.user.id).toString(), createdAt: post.createdAt, track: trackSnippet(post.track), comments: (post.comments || []).map(commentDto) };
}
async function ownedPost(id, user) {
  const post = await prisma.post.findUnique({ where: { id } });
  if (!post || (post.userId !== user.id && user.role !== "ADMIN")) { const e = new Error("Post not found"); e.status = 404; throw e; }
  return post;
}
async function ownedComment(id, user) {
  const comment = await prisma.comment.findUnique({ where: { id } });
  if (!comment || (comment.userId !== user.id && user.role !== "ADMIN")) { const e = new Error("Comment not found"); e.status = 404; throw e; }
  return comment;
}

const includePost = { user: true, track: true, comments: { include: { user: true }, orderBy: { createdAt: "asc" } } };

router.post("/", requireAuth, validate(postSchema), async (req, res, next) => {
  try {
    const post = await prisma.post.create({ data: { content: req.body.content, imageUrl: req.body.imageUrl, trackId: req.body.trackId, userId: req.user.id }, include: includePost });
    res.status(201).json(postDto(post));
  } catch (error) { next(error); }
});

router.post("/upload", requireAuth, upload.single("image"), async (req, res, next) => {
  try {
    if (req.file && !req.file.mimetype.startsWith("image/")) { const e = new Error("Must be an image"); e.status = 400; throw e; }
    const trackId = req.body.trackId ? toBigIntId(req.body.trackId, "trackId") : null;
    const post = await prisma.post.create({
      data: { content: req.body.content, imageUrl: req.file ? `/files/${req.file.filename}` : null, trackId, userId: req.user.id },
      include: includePost,
    });
    res.status(201).json(postDto(post));
  } catch (error) { next(error); }
});

router.put("/:id(\\d+)/image", requireAuth, upload.single("image"), async (req, res, next) => {
  try {
    await ownedPost(toBigIntId(req.params.id), req.user);
    if (!req.file || !req.file.mimetype.startsWith("image/")) { const e = new Error("Must be an image"); e.status = 400; throw e; }
    const post = await prisma.post.update({ where: { id: toBigIntId(req.params.id) }, data: { imageUrl: `/files/${req.file.filename}` }, include: includePost });
    res.json(postDto(post));
  } catch (error) { next(error); }
});

// BUG FIX: added cursor-based pagination (was fetching all rows)
router.get("/", async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 20, 50);
    const cursor = req.query.cursor ? toBigIntId(req.query.cursor, "cursor") : undefined;
    const posts = await prisma.post.findMany({
      where: cursor ? { id: { lt: cursor } } : {},
      include: includePost,
      orderBy: { id: "desc" },
      take: limit,
    });
    const nextCursor = posts.length === limit ? posts[posts.length - 1].id : null;
    res.json({ items: posts.map(postDto), nextCursor });
  } catch (error) { next(error); }
});

router.get("/:id(\\d+)", async (req, res, next) => {
  try {
    res.json(postDto(await prisma.post.findUniqueOrThrow({ where: { id: toBigIntId(req.params.id) }, include: includePost })));
  } catch (error) { next(error); }
});

router.put("/:id(\\d+)", requireAuth, validate(postSchema), async (req, res, next) => {
  try {
    await ownedPost(toBigIntId(req.params.id), req.user);
    const post = await prisma.post.update({ where: { id: toBigIntId(req.params.id) }, data: { content: req.body.content, imageUrl: req.body.imageUrl, trackId: req.body.trackId }, include: includePost });
    res.json(postDto(post));
  } catch (error) { next(error); }
});

router.delete("/:id(\\d+)", requireAuth, async (req, res, next) => {
  try {
    await ownedPost(toBigIntId(req.params.id), req.user);
    await prisma.post.delete({ where: { id: toBigIntId(req.params.id) } });
    res.status(204).send();
  } catch (error) { next(error); }
});

router.post("/:id(\\d+)/comments", requireAuth, validate(commentSchema), async (req, res, next) => {
  try {
    await prisma.post.findUniqueOrThrow({ where: { id: toBigIntId(req.params.id) } });
    const comment = await prisma.comment.create({ data: { content: req.body.content, postId: toBigIntId(req.params.id), userId: req.user.id }, include: { user: true } });
    res.status(201).json(commentDto(comment));
  } catch (error) { next(error); }
});

router.get("/:id(\\d+)/comments", async (req, res, next) => {
  try {
    await prisma.post.findUniqueOrThrow({ where: { id: toBigIntId(req.params.id) } });
    const comments = await prisma.comment.findMany({ where: { postId: toBigIntId(req.params.id) }, include: { user: true } });
    res.json(comments.map(commentDto));
  } catch (error) { next(error); }
});

router.get("/comments/:id", async (req, res, next) => {
  try {
    res.json(commentDto(await prisma.comment.findUniqueOrThrow({ where: { id: toBigIntId(req.params.id) }, include: { user: true } })));
  } catch (error) { next(error); }
});

router.put("/comments/:id", requireAuth, validate(commentSchema), async (req, res, next) => {
  try {
    await ownedComment(toBigIntId(req.params.id), req.user);
    const comment = await prisma.comment.update({ where: { id: toBigIntId(req.params.id) }, data: req.body, include: { user: true } });
    res.json(commentDto(comment));
  } catch (error) { next(error); }
});

router.delete("/comments/:id", requireAuth, async (req, res, next) => {
  try {
    await ownedComment(toBigIntId(req.params.id), req.user);
    await prisma.comment.delete({ where: { id: toBigIntId(req.params.id) } });
    res.status(204).send();
  } catch (error) { next(error); }
});

module.exports = router;
