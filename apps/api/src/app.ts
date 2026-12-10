import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { InMemoryRepository } from "./repositories/inMemoryRepository.js";
import { errorHandler, notFound, requestId } from "./lib/http.js";
import { createAuthRouter } from "./modules/auth/router.js";
import { createWorkspaceRouter } from "./modules/workspace/router.js";
import { pool } from "./database/pool.js";
import { rateLimit } from "express-rate-limit";

export function createApp(repository = new InMemoryRepository()) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(cors({
    origin: env.NODE_ENV === "development" ? true : ["http://localhost:3000"],
    credentials: true,
  }));
  app.use(express.json({ limit: "1mb" }));
  app.use(requestId);
  app.use("/api/v1", rateLimit({
    windowMs: 60 * 1000,
    limit: 300,
    standardHeaders: true,
    legacyHeaders: false,
  }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", service: "worksphere-api", timestamp: new Date().toISOString() });
  });

  app.get("/ready", async (_req, res) => {
    if (!pool) {
      return res.json({
        status: "ready",
        persistence: "in-memory-demo",
        postgres: "not-configured",
        redis: env.REDIS_URL ? "configured-but-not-connected" : "disabled",
        timestamp: new Date().toISOString(),
      });
    }
    try {
      await pool.query("SELECT 1");
      res.json({
        status: "ready",
        persistence: "in-memory-demo",
        postgres: "connected-but-not-used-by-domain-repository",
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({ status: "not_ready", persistence: "postgres-unavailable" });
    }
  });

  app.use("/api/v1/auth", createAuthRouter(repository));
  app.use("/api/v1", createWorkspaceRouter(repository));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
