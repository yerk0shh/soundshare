const { ZodError } = require("zod");

function notFound(_req, _res, next) {
  const error = new Error("Route not found");
  error.status = 404;
  next(error);
}

function errorHandler(error, _req, res, next) {
  void next;
  if (error instanceof ZodError) {
    return res.status(422).json({ error: "Validation failed", details: error.flatten() });
  }
  if (error.code === "P2002") {
    return res.status(409).json({ error: "Unique constraint violation" });
  }
  if (error.code === "P2025") {
    return res.status(404).json({ error: "Resource not found" });
  }
  const status = error.status || 500;
  res.status(status).json({ error: status === 500 ? "Internal server error" : error.message });
}

module.exports = { notFound, errorHandler };
