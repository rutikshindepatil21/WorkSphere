import { Router } from "express";
import { z } from "zod";
import { randomUUID, createHash } from "node:crypto";
import type { InMemoryRepository } from "../../repositories/inMemoryRepository.js";
import { hashPassword, verifyPassword, signAccessToken } from "../../auth/auth.js";
import { env } from "../../config/env.js";
import { HttpError } from "../../lib/http.js";
import { validateBody } from "../validation.js";
import { success } from "../response.js";
import { rateLimit } from "express-rate-limit";

export function createAuthRouter(repository: InMemoryRepository) {
  const router = Router();
  router.use(rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
  }));

  router.post("/register", validateBody(z.object({
    organizationName: z.string().trim().min(2).max(100),
    organizationSlug: z.string().trim().regex(/^[a-z0-9-]+$/).max(80),
    name: z.string().trim().min(2).max(100),
    email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
    password: z.string().min(12).max(128),
  })), (req, res, next) => {
    try {
      const duplicate = [...repository.memberships.values()].some(
        (membership) => membership.email === req.body.email,
      );
      if (duplicate) throw new HttpError(409, "CONFLICT", "An account already exists for this email");
      if ([...repository.organizations.values()].some(
        (organization) => organization.slug === req.body.organizationSlug,
      )) {
        throw new HttpError(409, "CONFLICT", "That organization URL is already in use");
      }
      const organization = repository.createOrganization(
        req.body.organizationName,
        req.body.organizationSlug,
      );
      const membership = {
        id: randomUUID(),
        organizationId: organization.id,
        userId: randomUUID(),
        email: req.body.email,
        name: req.body.name,
        role: "organization_owner" as const,
        passwordHash: hashPassword(req.body.password),
      };
      repository.memberships.set(membership.id, membership);
      const accessToken = signAccessToken({
        id: membership.userId,
        organizationId: membership.organizationId,
        role: membership.role,
        email: membership.email,
      });
      success(res, {
        accessToken,
        user: {
          id: membership.userId,
          name: membership.name,
          email: membership.email,
          role: membership.role,
          organizationId: membership.organizationId,
        },
      }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.post("/accept-invitation", validateBody(z.object({
    token: z.string().uuid(),
    name: z.string().trim().min(2).max(100),
    password: z.string().min(12).max(128),
  })), (req, res, next) => {
    try {
      const tokenHash = createHash("sha256").update(req.body.token).digest("hex");
      const invitation = [...repository.invitations.values()].find(
        (item) => item.tokenHash === tokenHash,
      );
      if (!invitation || invitation.acceptedAt ||
        new Date(invitation.expiresAt).getTime() <= Date.now()) {
        throw new HttpError(400, "VALIDATION_ERROR", "Invitation is invalid or expired");
      }
      const existing = [...repository.memberships.values()].find(
        (item) => item.organizationId === invitation.organizationId &&
          item.email === invitation.email,
      );
      if (existing) throw new HttpError(409, "CONFLICT", "This user is already an organization member");

      const membership = {
        id: randomUUID(),
        organizationId: invitation.organizationId,
        userId: randomUUID(),
        email: invitation.email,
        name: req.body.name,
        role: invitation.role,
        passwordHash: hashPassword(req.body.password),
      };
      repository.memberships.set(membership.id, membership);
      invitation.acceptedAt = new Date().toISOString();
      const accessToken = signAccessToken({
        id: membership.userId,
        organizationId: membership.organizationId,
        role: membership.role,
        email: membership.email,
      });
      success(res, {
        accessToken,
        user: { id: membership.userId, name: membership.name, email: membership.email, role: membership.role },
      }, 201);
    } catch (error) {
      next(error);
    }
  });

  router.post("/login", validateBody(z.object({
    email: z.string().trim().email().transform((value) => value.toLowerCase()),
    password: z.string().min(1).max(128),
  })), (req, res, next) => {
    const membership = [...repository.memberships.values()].find(
      (item) => item.email === req.body.email,
    );
    if (!membership || !verifyPassword(req.body.password, membership.passwordHash)) {
      return next(new HttpError(401, "UNAUTHENTICATED", "Invalid email or password"));
    }
    const refreshToken = randomUUID();
    membership.refreshTokenHash = createHash("sha256").update(refreshToken).digest("hex");
    membership.refreshTokenExpiresAt = new Date(
      Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
    ).toISOString();
    const accessToken = signAccessToken({
      id: membership.userId,
      organizationId: membership.organizationId,
      role: membership.role,
      email: membership.email,
    });
    success(res, {
      accessToken,
      refreshToken,
      user: { id: membership.userId, name: membership.name, email: membership.email, role: membership.role },
    });
  });

  router.post("/refresh", validateBody(z.object({ refreshToken: z.string().uuid() })), (req, res, next) => {
    const hash = createHash("sha256").update(req.body.refreshToken).digest("hex");
    const membership = [...repository.memberships.values()].find(
      (item) => item.refreshTokenHash === hash,
    );
    if (!membership || !membership.refreshTokenExpiresAt ||
      new Date(membership.refreshTokenExpiresAt).getTime() <= Date.now()) {
      return next(new HttpError(401, "UNAUTHENTICATED", "The refresh token is invalid or expired"));
    }
    const rotated = randomUUID();
    membership.refreshTokenHash = createHash("sha256").update(rotated).digest("hex");
    membership.refreshTokenExpiresAt = new Date(
      Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
    ).toISOString();
    const accessToken = signAccessToken({
      id: membership.userId,
      organizationId: membership.organizationId,
      role: membership.role,
      email: membership.email,
    });
    success(res, { accessToken, refreshToken: rotated });
  });

  router.post("/logout", validateBody(z.object({ refreshToken: z.string().uuid() })), (req, res) => {
    const hash = createHash("sha256").update(req.body.refreshToken).digest("hex");
    const membership = [...repository.memberships.values()].find(
      (item) => item.refreshTokenHash === hash,
    );
    if (membership) {
      membership.refreshTokenHash = undefined;
      membership.refreshTokenExpiresAt = undefined;
    }
    res.status(204).send();
  });

  return router;
}
