import jwt from "jsonwebtoken";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../lib/http.js";

export type Role = "platform_admin" | "organization_owner" | "project_manager" | "team_member" | "auditor";
export interface AuthUser {
  id: string;
  organizationId: string;
  role: Role;
  email: string;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, derived] = stored.split(":");
  if (!salt || !derived) return false;
  const actual = scryptSync(password, salt, 64).toString("hex");
  const expected = Buffer.from(derived, "hex");
  const candidate = Buffer.from(actual, "hex");
  return expected.length === candidate.length && timingSafeEqual(expected, candidate);
}

export function signAccessToken(user: AuthUser) {
  return jwt.sign(
    { sub: user.id, organizationId: user.organizationId, role: user.role, email: user.email },
    env.JWT_ACCESS_SECRET,
    { expiresIn: `${env.ACCESS_TOKEN_TTL_MINUTES}m`, issuer: "worksphere" },
  );
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    return next(new HttpError(401, "UNAUTHENTICATED", "Authentication is required"));
  }
  try {
    const payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET, {
      issuer: "worksphere",
    }) as jwt.JwtPayload;
    req.user = {
      id: String(payload.sub),
      organizationId: String(payload.organizationId),
      role: payload.role as Role,
      email: String(payload.email),
    };
    next();
  } catch {
    next(new HttpError(401, "UNAUTHENTICATED", "The access token is invalid or expired"));
  }
}

export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new HttpError(403, "FORBIDDEN", "You do not have permission for this operation"));
    }
    next();
  };
}
