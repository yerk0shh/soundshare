const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yamljs");
const { config } = require("./config");
const { serializeBigInt } = require("./utils/bigint");
const { errorHandler, notFound } = require("./middleware/error");
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const trackRoutes = require("./routes/tracks");
const playlistRoutes = require("./routes/playlists");
const postRoutes = require("./routes/posts");
const historyRoutes = require("./routes/history");
const socialRoutes = require("./routes/social");
const artistRoutes = require("./routes/artists");
const albumRoutes = require("./routes/albums");

function createApp() {
  const app = express();
  const openapi = YAML.load(path.join(__dirname, "..", "openapi.yaml"));

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) return callback(null, true);
      return callback(new Error("CORS origin is not allowed"));
    },
    credentials: true
  }));
  app.use(express.json({ limit: "1mb" }));
  app.use("/files", express.static(path.join(process.cwd(), "uploads")));
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi));

  app.use((_req, res, next) => {
    const originalJson = res.json.bind(res);
    res.json = (body) => originalJson(serializeBigInt(body));
    next();
  });

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/tracks", trackRoutes);
  app.use("/api/playlists", playlistRoutes);
  app.use("/api/posts", postRoutes);
  app.use("/api/history", historyRoutes);
  app.use("/api/social", socialRoutes);
  app.use("/api/artists", artistRoutes);
  app.use("/api/albums", albumRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
