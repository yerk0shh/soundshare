const { Queue } = require("bullmq");
const { config } = require("../config");

let emailQueue = null;

function getEmailQueue() {
  if (!emailQueue && config.REDIS_URL) {
    const url = new URL(config.REDIS_URL);
    emailQueue = new Queue("email", {
      connection: {
        host: url.hostname,
        port: parseInt(url.port) || 6379,
        password: url.password || undefined,
      },
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "exponential", delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return emailQueue;
}

/**
 * Enqueue an email job. Falls back to direct send if Redis is unavailable.
 */
async function enqueueEmail(type, payload) {
  const queue = getEmailQueue();
  if (queue) {
    await queue.add(type, payload);
  } else {
    // Fallback: send synchronously (dev without Redis)
    const { sendEmail } = require("../utils/mailer");
    await sendEmail(type, payload).catch((err) =>
      console.error("[email fallback]", err.message)
    );
  }
}

module.exports = { getEmailQueue, enqueueEmail };
