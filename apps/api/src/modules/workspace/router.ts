import { Router } from "express";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import type { InMemoryRepository, Project, Task } from "../../repositories/inMemoryRepository.js";
import { requireAuth, requireRole } from "../../auth/auth.js";
import { HttpError } from "../../lib/http.js";
import { validateBody, validateParams } from "../validation.js";
import { paginated, success } from "../response.js";

const idParam = z.object({ id: z.string().uuid().or(z.string().regex(/^[a-z-]+-[a-z0-9-]+$/i)) });
const pageQuery = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});

export function createWorkspaceRouter(repository: InMemoryRepository) {
  const router = Router();
  router.use(requireAuth);

  const paramId = (value: string | string[] | undefined) =>
    typeof value === "string" ? value : "";

  const tenantItem = (req: { user?: { organizationId: string } }, organizationId: string) => {
    if (req.user?.organizationId !== organizationId) {
      throw new HttpError(404, "NOT_FOUND", "Resource was not found");
    }
  };

  const requireOrganizationMember = (organizationId: string, userId: string) => {
    const membership = [...repository.memberships.values()].some(
      (item) => item.organizationId === organizationId && item.userId === userId,
    );
    if (!membership) {
      throw new HttpError(400, "VALIDATION_ERROR", "User is not a member of this organization");
    }
  };

  router.get("/organizations/me", (req, res) => {
    const organization = repository.organizations.get(req.user!.organizationId);
    if (!organization) throw new HttpError(404, "NOT_FOUND", "Organization was not found");
    success(res, organization);
  });

  router.post("/organizations/me/invitations",
    requireRole("organization_owner", "platform_admin"),
    validateBody(z.object({
      email: z.string().email().max(254).transform((value) => value.toLowerCase()),
      role: z.enum(["organization_owner", "project_manager", "team_member", "auditor"]),
    })),
    (req, res, next) => {
      try {
        const duplicate = [...repository.invitations.values()].some((item) =>
          item.organizationId === req.user!.organizationId &&
          item.email === req.body.email &&
          !item.acceptedAt
        );
        if (duplicate) throw new HttpError(409, "CONFLICT", "This email already has a pending invitation");
        const rawToken = randomUUID();
        const invitation = {
          id: randomUUID(),
          organizationId: req.user!.organizationId,
          email: req.body.email,
          role: req.body.role,
          tokenHash: createHash("sha256").update(rawToken).digest("hex"),
          expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
          createdAt: repository.now(),
        };
        repository.invitations.set(invitation.id, invitation);
        repository.activities.set(randomUUID(), {
          id: randomUUID(),
          organizationId: req.user!.organizationId,
          actorId: req.user!.id,
          entityType: "invitation",
          entityId: invitation.id,
          action: "created",
          metadata: { email: invitation.email, role: invitation.role },
          createdAt: repository.now(),
        });
        const response = {
          id: invitation.id,
          email: invitation.email,
          role: invitation.role,
          expiresAt: invitation.expiresAt,
          ...(process.env.NODE_ENV !== "production" ? { demoToken: rawToken } : {}),
        };
        success(res, response, 201);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/teams",
    requireRole("organization_owner", "project_manager", "platform_admin"),
    validateBody(z.object({ name: z.string().trim().min(2).max(100), memberIds: z.array(z.string()).max(500).default([]) })),
    (req, res, next) => {
      try {
      const memberIds = req.body.memberIds as string[];
      for (const memberId of memberIds) {
        requireOrganizationMember(req.user!.organizationId, memberId);
      }
      const team = {
        id: randomUUID(),
        organizationId: req.user!.organizationId,
        name: req.body.name,
        memberIds: [...new Set(memberIds)],
        createdAt: repository.now(),
      };
      repository.teams.set(team.id, team);
      success(res, team, 201);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/teams", (req, res) => {
    const data = [...repository.teams.values()].filter(
      (item) => item.organizationId === req.user!.organizationId,
    );
    paginated(res, data, 1, data.length || 20, data.length);
  });

  router.post("/projects",
    requireRole("organization_owner", "project_manager", "platform_admin"),
    validateBody(z.object({
      name: z.string().trim().min(2).max(150),
      description: z.string().trim().max(5000).default(""),
      status: z.enum(["planned", "active", "paused", "completed"]).default("planned"),
      ownerId: z.string().min(1).max(128),
      teamIds: z.array(z.string()).max(100).default([]),
    })),
    (req, res, next) => {
      try {
      requireOrganizationMember(req.user!.organizationId, req.body.ownerId);
      for (const teamId of req.body.teamIds as string[]) {
        const team = repository.teams.get(teamId);
        if (!team || team.organizationId !== req.user!.organizationId) {
          throw new HttpError(400, "VALIDATION_ERROR", "Project team is invalid");
        }
      }
      const now = repository.now();
      const project: Project = {
        id: randomUUID(),
        organizationId: req.user!.organizationId,
        name: req.body.name,
        description: req.body.description,
        status: req.body.status,
        ownerId: req.body.ownerId,
        teamIds: [...new Set(req.body.teamIds as string[])],
        version: 1,
        createdAt: now,
        updatedAt: now,
      };
      repository.projects.set(project.id, project);
      repository.activities.set(randomUUID(), {
        id: randomUUID(),
        organizationId: req.user!.organizationId,
        actorId: req.user!.id,
        entityType: "project",
        entityId: project.id,
        action: "created",
        metadata: { name: project.name },
        createdAt: now,
      });
      success(res, project, 201);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/projects", (req, res) => {
    const query = pageQuery.parse(req.query);
    const all = [...repository.projects.values()].filter(
      (item) => item.organizationId === req.user!.organizationId,
    );
    const start = (query.page - 1) * query.limit;
    paginated(res, all.slice(start, start + query.limit), query.page, query.limit, all.length);
  });

  router.patch("/projects/:id",
    requireRole("organization_owner", "project_manager", "platform_admin"),
    validateParams(idParam),
    validateBody(z.object({
      expectedVersion: z.number().int().positive(),
      name: z.string().trim().min(2).max(150).optional(),
      description: z.string().trim().max(5000).optional(),
      status: z.enum(["planned", "active", "paused", "completed"]).optional(),
      teamIds: z.array(z.string()).max(100).optional(),
    }).refine((value) => Object.keys(value).length > 1, "At least one change is required")),
    (req, res, next) => {
      try {
        const project = repository.projects.get(paramId(req.params.id));
        if (!project) throw new HttpError(404, "NOT_FOUND", "Project was not found");
        tenantItem(req, project.organizationId);
        if (project.version !== req.body.expectedVersion) {
          throw new HttpError(409, "CONFLICT", "The project changed after it was loaded");
        }
        const { expectedVersion: _expectedVersion, ...changes } = req.body;
        Object.assign(project, changes, { version: project.version + 1, updatedAt: repository.now() });
        repository.activities.set(randomUUID(), {
          id: randomUUID(),
          organizationId: req.user!.organizationId,
          actorId: req.user!.id,
          entityType: "project",
          entityId: project.id,
          action: "updated",
          metadata: { changes },
          createdAt: repository.now(),
        });
        success(res, project);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/projects/:id/milestones",
    requireRole("organization_owner", "project_manager", "platform_admin"),
    validateParams(idParam),
    validateBody(z.object({
      name: z.string().trim().min(2).max(150),
      dueDate: z.string().date(),
      status: z.enum(["planned", "active", "completed"]).default("planned"),
    })),
    (req, res, next) => {
      const project = repository.projects.get(paramId(req.params.id));
      if (!project) return next(new HttpError(404, "NOT_FOUND", "Project was not found"));
      try {
        tenantItem(req, project.organizationId);
        const milestone = {
          id: randomUUID(),
          organizationId: req.user!.organizationId,
          projectId: project.id,
          name: req.body.name,
          dueDate: req.body.dueDate,
          status: req.body.status,
          createdAt: repository.now(),
        };
        repository.milestones.set(milestone.id, milestone);
        success(res, milestone, 201);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/projects/:id/tasks",
    requireRole("organization_owner", "project_manager", "team_member", "platform_admin"),
    validateParams(idParam),
    validateBody(z.object({
      title: z.string().trim().min(2).max(200),
      description: z.string().trim().max(5000).default(""),
      status: z.enum(["todo", "in_progress", "blocked", "done"]).default("todo"),
      milestoneId: z.string().uuid().optional(),
      parentTaskId: z.string().uuid().optional(),
      assigneeId: z.string().optional(),
      dueDate: z.string().date().optional(),
    })),
    (req, res, next) => {
      const project = repository.projects.get(paramId(req.params.id));
      if (!project) return next(new HttpError(404, "NOT_FOUND", "Project was not found"));
      try {
        tenantItem(req, project.organizationId);
        if (req.body.milestoneId) {
          const milestone = repository.milestones.get(req.body.milestoneId);
          if (!milestone || milestone.projectId !== project.id ||
            milestone.organizationId !== req.user!.organizationId) {
            throw new HttpError(400, "VALIDATION_ERROR", "Milestone is invalid");
          }
        }
        if (req.body.assigneeId) {
          requireOrganizationMember(req.user!.organizationId, req.body.assigneeId);
        }
        if (req.body.parentTaskId) {
          const parent = repository.tasks.get(req.body.parentTaskId);
          if (!parent || parent.projectId !== project.id || parent.organizationId !== req.user!.organizationId) {
            throw new HttpError(400, "VALIDATION_ERROR", "Parent task is invalid");
          }
        }
        const now = repository.now();
        const task: Task = {
          id: randomUUID(),
          organizationId: req.user!.organizationId,
          projectId: project.id,
          title: req.body.title,
          description: req.body.description,
          status: req.body.status,
          milestoneId: req.body.milestoneId,
          parentTaskId: req.body.parentTaskId,
          assigneeId: req.body.assigneeId,
          dueDate: req.body.dueDate,
          version: 1,
          createdAt: now,
          updatedAt: now,
        };
        repository.tasks.set(task.id, task);
        repository.activities.set(randomUUID(), {
          id: randomUUID(),
          organizationId: task.organizationId,
          actorId: req.user!.id,
          entityType: "task",
          entityId: task.id,
          action: "created",
          metadata: { title: task.title, projectId: project.id },
          createdAt: now,
        });
        success(res, task, 201);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/projects/:id/tasks", validateParams(idParam), (req, res, next) => {
    const project = repository.projects.get(paramId(req.params.id));
    if (!project) return next(new HttpError(404, "NOT_FOUND", "Project was not found"));
    tenantItem(req, project.organizationId);
    const tasks = [...repository.tasks.values()].filter(
      (item) => item.projectId === project.id && item.organizationId === req.user!.organizationId,
    );
    paginated(res, tasks, 1, tasks.length || 20, tasks.length);
  });

  router.patch("/tasks/:id",
    requireRole("organization_owner", "project_manager", "team_member", "platform_admin"),
    validateParams(idParam),
    validateBody(z.object({
      expectedVersion: z.number().int().positive(),
      title: z.string().trim().min(2).max(200).optional(),
      description: z.string().trim().max(5000).optional(),
      status: z.enum(["todo", "in_progress", "blocked", "done"]).optional(),
      assigneeId: z.string().nullable().optional(),
      dueDate: z.string().date().nullable().optional(),
    }).refine((value) => Object.keys(value).length > 1, "At least one change is required")),
    (req, res, next) => {
      try {
        const task = repository.tasks.get(paramId(req.params.id));
        if (!task) throw new HttpError(404, "NOT_FOUND", "Task was not found");
        tenantItem(req, task.organizationId);
        if (task.version !== req.body.expectedVersion) {
          throw new HttpError(409, "CONFLICT", "The task changed after it was loaded");
        }
        const { expectedVersion: _expectedVersion, ...changes } = req.body;
        Object.assign(task, changes, { version: task.version + 1, updatedAt: repository.now() });
        const notificationKey = `${task.id}:${task.version}:${req.user!.id}`;
        repository.activities.set(randomUUID(), {
          id: randomUUID(),
          organizationId: task.organizationId,
          actorId: req.user!.id,
          entityType: "task",
          entityId: task.id,
          action: "updated",
          metadata: { changes, deduplicationKey: notificationKey },
          createdAt: repository.now(),
        });
        success(res, task);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post("/tasks/:id/comments",
    requireRole("organization_owner", "project_manager", "team_member", "platform_admin"),
    validateParams(idParam),
    validateBody(z.object({ body: z.string().trim().min(1).max(5000) })),
    (req, res, next) => {
      const task = repository.tasks.get(paramId(req.params.id));
      if (!task) return next(new HttpError(404, "NOT_FOUND", "Task was not found"));
      try {
        tenantItem(req, task.organizationId);
        const comment = {
          id: randomUUID(),
          organizationId: task.organizationId,
          taskId: task.id,
          authorId: req.user!.id,
          body: req.body.body,
          createdAt: repository.now(),
        };
        repository.comments.set(comment.id, comment);
        success(res, comment, 201);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/tasks/:id/comments", validateParams(idParam), (req, res, next) => {
    const task = repository.tasks.get(paramId(req.params.id));
    if (!task) return next(new HttpError(404, "NOT_FOUND", "Task was not found"));
    try {
      tenantItem(req, task.organizationId);
      const comments = [...repository.comments.values()].filter(
        (item) => item.taskId === task.id,
      );
      paginated(res, comments, 1, comments.length || 20, comments.length);
    } catch (error) {
      next(error);
    }
  });

  router.post("/ai/answer",
    validateBody(z.object({
      projectId: z.string().min(1).max(128),
      question: z.string().trim().min(1).max(600),
      idempotencyKey: z.string().min(1).max(128),
    })),
    async (req, res, next) => {
      const project = repository.projects.get(req.body.projectId);
      if (!project) return next(new HttpError(404, "NOT_FOUND", "Project was not found"));
      try {
        tenantItem(req, project.organizationId);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 20_000);
        let response: globalThis.Response | undefined;
        const evidence = [...repository.tasks.values()]
          .filter((task) =>
            task.organizationId === req.user!.organizationId &&
            task.projectId === project.id
          )
          .map((task) => `${task.title}: ${task.status}${task.dueDate ? `, due ${task.dueDate}` : ""}`)
          .slice(0, 20);
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            response = await fetch(`${process.env.AI_SERVICE_URL ?? "http://localhost:8000"}/api/v1/ai/answer`, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-request-id": res.locals.requestId,
                "x-service-token": process.env.AI_SERVICE_TOKEN ?? "",
                "x-idempotency-key": req.body.idempotencyKey,
              },
              body: JSON.stringify({
                organization_id: req.user!.organizationId,
                project_id: project.id,
                question: req.body.question,
                evidence,
              }),
              signal: controller.signal,
            });
            if (response.ok) break;
          } catch {
          }
          if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
        }
        clearTimeout(timeout);
        if (!response?.ok) {
          return next(new HttpError(503, "PROVIDER_ERROR", "The AI capability is temporarily unavailable"));
        }
        const payload = await response.json();
        success(res, payload);
      } catch (error) {
        next(error);
      }
    },
  );

  router.get("/activity", (req, res) => {
    const all = [...repository.activities.values()]
      .filter((item) => item.organizationId === req.user!.organizationId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    paginated(res, all, 1, all.length || 20, all.length);
  });

  return router;
}
