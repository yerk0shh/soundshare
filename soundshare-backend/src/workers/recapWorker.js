const { Queue, Worker } = require("bullmq");
const { config } = require("../config");
const { prisma } = require("../db");
const { enqueueEmail } = require("../queues/emailQueue");

let recapQueue = null;
let recapWorker = null;

function getRecapQueue() {
  if (!recapQueue && config.REDIS_URL) {
    const url = new URL(config.REDIS_URL);
    recapQueue = new Queue("weekly-recap", {
      connection: {
        host: url.hostname,
        port: parseInt(url.port) || 6379,
        password: url.password || undefined,
      },
    });
  }
  return recapQueue;
}

async function generateWeeklyRecap(userId) {
  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - weekStart.getDay()); // Monday
  weekStart.setHours(0, 0, 0, 0);

  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  // Top tracks this week
  const grouped = await prisma.listeningHistory.groupBy({
    by: ["trackId"],
    where: { userId, playedAt: { gte: weekAgo } },
    _count: { trackId: true },
    orderBy: { _count: { trackId: "desc" } },
    take: 5,
  });

  const trackIds = grouped.map((g) => g.trackId);
  const tracks = await prisma.track.findMany({ where: { id: { in: trackIds } } });

  const topTracks = grouped.map((g) => {
    const track = tracks.find((t) => t.id === g.trackId);
    return { title: track?.title || "Unknown", artist: track?.artist || "", count: g._count.trackId };
  });

  // Top artists
  const artistGrouped = await prisma.listeningHistory.groupBy({
    by: ["trackId"],
    where: { userId, playedAt: { gte: weekAgo } },
    _count: { trackId: true },
    orderBy: { _count: { trackId: "desc" } },
    take: 20,
  });

  const artistMap = {};
  for (const g of artistGrouped) {
    const track = tracks.find((t) => t.id === g.trackId);
    if (track) {
      artistMap[track.artist] = (artistMap[track.artist] || 0) + g._count.trackId;
    }
  }
  const topArtists = Object.entries(artistMap)
    .map(([artist, count]) => ({ artist, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  const totalPlays = grouped.reduce((sum, g) => sum + g._count.trackId, 0);

  // Upsert recap
  await prisma.weeklyRecap.upsert({
    where: { userId_weekStart: { userId, weekStart } },
    create: { userId, weekStart, topTracks, topArtists, totalPlays },
    update: { topTracks, topArtists, totalPlays },
  });

  return { topTracks, topArtists, totalPlays };
}

function startRecapWorker() {
  if (!config.REDIS_URL) {
    console.log("[recap-worker] Redis not configured, worker skipped");
    return;
  }

  const url = new URL(config.REDIS_URL);
  const connection = {
    host: url.hostname,
    port: parseInt(url.port) || 6379,
    password: url.password || undefined,
  };

  // Schedule: every Sunday at midnight
  const queue = getRecapQueue();
  if (queue) {
    queue.add(
      "generate-all-recaps",
      {},
      {
        repeat: { pattern: "0 0 * * 0" }, // Sundays
        jobId: "weekly-recap-cron",
      }
    ).catch(console.error);
  }

  recapWorker = new Worker(
    "weekly-recap",
    async (job) => {
      console.log("[recap-worker] Generating weekly recaps for all users...");
      const users = await prisma.user.findMany({
        select: { id: true, email: true, username: true, emailVerified: true },
      });

      for (const user of users) {
        try {
          const recap = await generateWeeklyRecap(user.id);
          if (user.emailVerified && recap.totalPlays > 0) {
            await enqueueEmail("weekly_recap", {
              to: user.email,
              username: user.username,
              ...recap,
            });
          }
        } catch (err) {
          console.error(`[recap-worker] Failed for user ${user.id}:`, err.message);
        }
      }
      console.log(`[recap-worker] Done for ${users.length} users`);
    },
    { connection, concurrency: 1 }
  );

  recapWorker.on("failed", (job, err) =>
    console.error(`[recap-worker] Job failed: ${err.message}`)
  );

  console.log("[recap-worker] Started (cron: every Sunday midnight)");
}

module.exports = { startRecapWorker, generateWeeklyRecap };
