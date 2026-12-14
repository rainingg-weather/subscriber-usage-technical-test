import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { createUsageRouter } from "./routes/usageRoutes.js";
import { createUsageStore } from "./store/usageStore.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, "public");

/**
 * Builds and configures the Express application instance.
 *
 * @param {{ store?: ReturnType<typeof createUsageStore>, seedData?: boolean }} [options]
 */
export function createApp({ store, seedData = false } = {}) {
  const usageStore = store || createUsageStore({ seed: seedData });
  const app = express();

  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  // Handle malformed JSON payloads cleanly
  app.use((err, _req, res, next) => {
    if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_JSON",
          message: "Malformed JSON request body."
        }
      });
    }
    return next(err);
  });

  app.use(express.static(PUBLIC_DIR));
  app.use("/api", createUsageRouter(usageStore));

  // Catch unmatched API routes as JSON 404
  app.use("/api", (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: "ROUTE_NOT_FOUND",
        message: `Endpoint ${req.method} ${req.originalUrl} not found.`
      }
    });
  });

  // Fallback internal error handler
  app.use((err, _req, res, _next) => {
    console.error("[Server Error]", err);
    res.status(500).json({
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected internal error occurred."
      }
    });
  });

  return { app, store: usageStore };
}
