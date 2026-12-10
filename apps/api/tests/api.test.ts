import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app.js";
import { InMemoryRepository } from "../src/repositories/inMemoryRepository.js";

describe("WorkSphere API", () => {
  it("registers an organization and enforces a validation failure", async () => {
    const app = createApp(new InMemoryRepository(false));

    const invalid = await request(app).post("/api/v1/auth/register").send({
      organizationName: "A",
      organizationSlug: "bad slug",
      name: "Alex",
      email: "alex@example.com",
      password: "long-valid-password",
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe("VALIDATION_ERROR");

    const registered = await request(app).post("/api/v1/auth/register").send({
      organizationName: "Northstar",
      organizationSlug: "northstar",
      name: "Alex Morgan",
      email: "alex@example.com",
      password: "long-valid-password",
    });
    expect(registered.status).toBe(201);
    expect(registered.body.data.accessToken).toBeTruthy();
  });

  it("rejects tenant access when no authentication is supplied", async () => {
    const app = createApp(new InMemoryRepository());
    const response = await request(app).get("/api/v1/projects");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("creates a project and prevents stale concurrent updates", async () => {
    const app = createApp(new InMemoryRepository(false));
    const auth = await request(app).post("/api/v1/auth/register").send({
      organizationName: "Northstar",
      organizationSlug: "northstar",
      name: "Alex Morgan",
      email: "alex@example.com",
      password: "long-valid-password",
    });
    const token = auth.body.data.accessToken;

    const created = await request(app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({
        name: "Website redesign",
        description: "Improve the customer site",
        status: "active",
        ownerId: auth.body.data.user.id,
      });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const first = await request(app)
      .patch(`/api/v1/projects/${id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ expectedVersion: 1, name: "Website refresh" });
    expect(first.status).toBe(200);
    expect(first.body.data.version).toBe(2);

    const stale = await request(app)
      .patch(`/api/v1/projects/${id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ expectedVersion: 1, name: "Silent overwrite" });
    expect(stale.status).toBe(409);
  });

  it("has health and readiness endpoints", async () => {
    const app = createApp(new InMemoryRepository());
    expect((await request(app).get("/health")).status).toBe(200);
    expect((await request(app).get("/ready")).status).toBe(200);
  });

  it("isolates projects by organization", async () => {
    const app = createApp(new InMemoryRepository(false));
    const first = await request(app).post("/api/v1/auth/register").send({
      organizationName: "First Studio",
      organizationSlug: "first-studio",
      name: "First Owner",
      email: "first@example.com",
      password: "long-valid-password",
    });
    const second = await request(app).post("/api/v1/auth/register").send({
      organizationName: "Second Studio",
      organizationSlug: "second-studio",
      name: "Second Owner",
      email: "second@example.com",
      password: "another-valid-password",
    });
    const project = await request(app)
      .post("/api/v1/projects")
      .set("Authorization", `Bearer ${first.body.data.accessToken}`)
      .send({
        name: "Private project",
        description: "",
        status: "active",
        ownerId: first.body.data.user.id,
      });

    const response = await request(app)
      .get(`/api/v1/projects/${project.body.data.id}/tasks`)
      .set("Authorization", `Bearer ${second.body.data.accessToken}`);
    expect(response.status).toBe(404);
  });

  it("accepts an invitation once and rejects token reuse", async () => {
    const app = createApp(new InMemoryRepository(false));
    const owner = await request(app).post("/api/v1/auth/register").send({
      organizationName: "Northstar",
      organizationSlug: "northstar",
      name: "Alex Morgan",
      email: "alex@example.com",
      password: "long-valid-password",
    });
    const invited = await request(app)
      .post("/api/v1/organizations/me/invitations")
      .set("Authorization", `Bearer ${owner.body.data.accessToken}`)
      .send({ email: "member@example.com", role: "team_member" });
    expect(invited.status).toBe(201);
    const accepted = await request(app).post("/api/v1/auth/accept-invitation").send({
      token: invited.body.data.demoToken,
      name: "Team Member",
      password: "another-valid-password",
    });
    expect(accepted.status).toBe(201);

    const reused = await request(app).post("/api/v1/auth/accept-invitation").send({
      token: invited.body.data.demoToken,
      name: "Team Member",
      password: "another-valid-password",
    });
    expect(reused.status).toBe(400);
  });
});
