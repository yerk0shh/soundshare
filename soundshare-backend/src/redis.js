const { createClient } = require("redis");
const { config } = require("./config");

let redisClient = null;

async function getRedisClient() {
  if (redisClient) return redisClient;
  if (!config.REDIS_URL) return null;

  const client = createClient({
    url: config.REDIS_URL,
    socket: { reconnectStrategy: false },
  });
  client.on("error", (err) => console.error("[redis] client error", err.message));

  await client.connect();
  redisClient = client;
  return redisClient;
}

async function disconnectRedis() {
  if (redisClient) {
    await redisClient.quit();
    redisClient = null;
  }
}

module.exports = { getRedisClient, disconnectRedis };
