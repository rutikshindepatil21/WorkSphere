import { randomUUID } from "node:crypto";
import type { Role } from "../auth/auth.js";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
}

export interface Membership {
  id: string;
  organizationId: string;
  userId: string;
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
  refreshTokenHash?: string;
  refreshTokenExpiresAt?: string;
}

export interface Team {
  id: string;
  organizationId: string;
  name: string;
  memberIds: string[];
  createdAt: string;
}

export interface Project {
  id: string;
  organizationId: string;
  name: string;
  description: string;
  status: "planned" | "active" | "paused" | "completed";
  ownerId: string;
  teamIds: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Milestone {
  id: string;
  organizationId: string;
  projectId: string;
  name: string;
  dueDate: string;
  status: "planned" | "active" | "completed";
  createdAt: string;
}

export interface Task {
  id: string;
  organizationId: string;
  projectId: string;
  milestoneId?: string;
  parentTaskId?: string;
  title: string;
  description: string;
  status: "todo" | "in_progress" | "blocked" | "done";
  assigneeId?: string;
  dueDate?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  organizationId: string;
  taskId: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  organizationId: string;
  actorId: string;
  entityType: string;
  entityId: string;
  action: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface Invitation {
  id: string;
  organizationId: string;
  email: string;
  role: Role;
  tokenHash: string;
  expiresAt: string;
  acceptedAt?: string;
  createdAt: string;
}

export class InMemoryRepository {
  organizations = new Map<string, Organization>();
  memberships = new Map<string, Membership>();
  teams = new Map<string, Team>();
  projects = new Map<string, Project>();
  milestones = new Map<string, Milestone>();
  tasks = new Map<string, Task>();
  comments = new Map<string, Comment>();
  activities = new Map<string, Activity>();
  invitations = new Map<string, Invitation>();

  constructor(seed = true) {
    if (seed) this.seed();
  }

  private seed() {
    const orgId = "org-northstar";
    this.organizations.set(orgId, {
      id: orgId,
      name: "Northstar Studio",
      slug: "northstar",
      createdAt: new Date().toISOString(),
    });
  }

  now() {
    return new Date().toISOString();
  }

  createOrganization(name: string, slug: string) {
    const organization: Organization = {
      id: randomUUID(),
      name,
      slug,
      createdAt: this.now(),
    };
    this.organizations.set(organization.id, organization);
    return organization;
  }
}
