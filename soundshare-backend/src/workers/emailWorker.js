const { Worker } = require("bullmq");
const { config } = require("../config");
const { sendEmail } = require("../utils/mailer");

let worker = null;

function startEmailWorker() {
  if (!config.REDIS_URL) {
    console.log("[email-worker] Redis not configured, worker skipped");
    return null;
  }

  const url = new URL(config.REDIS_URL);
  worker = new Worker(
    "email",
    async (job) => {
      console.log(`[email-worker] Processing job ${job.id} type=${job.name}`);
      await sendEmail(job.name, job.data);
      console.log(`[email-worker] Sent ${job.name} to ${job.data.to}`);
    },
    {
      connection: {
        host: url.hostname,
        port: parseInt(url.port) || 6379,
        password: url.password || undefined,
      },
      concurrency: 5,
    }
  );

  worker.on("completed", (job) =>
    console.log(`[email-worker] Job ${job.id} completed`)
  );
  worker.on("failed", (job, err) =>
    console.error(`[email-worker] Job ${job?.id} failed: ${err.message}`)
  );

  console.log("[email-worker] Started");
  return worker;
}

async function stopEmailWorker() {
  if (worker) {
    await worker.close();
    worker = null;
  }
}

module.exports = { startEmailWorker, stopEmailWorker };
