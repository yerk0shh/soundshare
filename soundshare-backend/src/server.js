const { createApp } = require("./app");
const { config } = require("./config");
const { disconnectPrisma } = require("./db");
const { startEmailWorker, stopEmailWorker } = require("./workers/emailWorker");
const { startRecapWorker } = require("./workers/recapWorker");

const app = createApp();
const server = app.listen(config.PORT, () => {
  console.log(`SoundShare API listening on port ${config.PORT}`);
});

// Start background workers
startEmailWorker();
startRecapWorker();

async function shutdown() {
  console.log("Shutting down gracefully...");
  server.close(async () => {
    await stopEmailWorker();
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
