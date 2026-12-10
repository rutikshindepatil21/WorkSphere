import { createHash } from "node:crypto";
import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { logger } from "../lib/logger.js";

export interface NotificationJob {
  organizationId: string;
  entityType: "task" | "project";
  entityId: string;
  version: number;
  actorId: string;
  action: string;
}

export function notificationDeduplicationKey(job: NotificationJob) {
  return createHash("sha256").update(
    JSON.stringify({
      organizationId: job.organizationId,
      entityType: job.entityType,
      entityId: job.entityId,
      version: job.version,
      action: job.action,
    }),
  ).digest("hex");
}

export function createNotificationQueue(redisUrl: string) {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue<NotificationJob>("worksphere-notifications", { connection });

  const worker = new Worker<NotificationJob>(
    "worksphere-notifications",
    async (job) => {
      const key = notificationDeduplicationKey(job.data);
      logger.info({ jobId: job.id, deduplicationKey: key, action: job.data.action }, "Notification job processed");
      return { delivered: true, deduplicationKey: key };
    },
    { connection },
  );

  worker.on("failed", (job, error) => {
    logger.error({ jobId: job?.id, error: error.message }, "Notification job failed");
  });

  return {
    enqueue: (job: NotificationJob) =>
      queue.add("notification", job, {
        jobId: notificationDeduplicationKey(job),
        attempts: 5,
        backoff: { type: "exponential", delay: 500 },
        removeOnComplete: true,
        removeOnFail: false,
      }),
    close: async () => {
      await worker.close();
      await queue.close();
      await connection.quit();
    },
  };
}
