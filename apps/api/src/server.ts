import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { pool } from "./database/pool.js";

const app = createApp();
const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, "WorkSphere Express API started");
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    logger.info({ signal }, "Graceful shutdown started");
    server.close((error) => {
      if (error) {
        logger.error({ error }, "Graceful shutdown failed");
        process.exit(1);
      }
      void pool?.end().then(() => process.exit(0));
      if (!pool) process.exit(0);
    });
  });
}
