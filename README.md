# WorkSphere

WorkSphere is a responsive project-workspace UI prototype built with Next.js App Router, TypeScript, Tailwind CSS, TanStack Query, and Zod. This first increment demonstrates the dashboard and an optional AI-assisted project Q&A workflow. It is not the complete multi-tenant SaaS described in the learner brief.

## Repository layout

```text
.
├── src/                 # Next.js frontend
├── apps/api/            # Express REST API
├── apps/analytics/      # FastAPI analytics and AI service
├── apps/processing/     # Streaming Python export processor
├── tests/               # Frontend/demo tests
└── docs/                # Architecture and assessment evidence
```

## Run locally

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without AI credentials the assistant uses a deterministic sample response, so the UI remains usable offline. Do not put a provider key in a `NEXT_PUBLIC_*` variable.

To enable an OpenAI-compatible provider, set `AI_PROVIDER_BASE_URL`, `AI_API_KEY`, and `AI_MODEL` in `.env.local`. For example:

```dotenv
AI_PROVIDER_BASE_URL=https://api.example.com/v1
AI_API_KEY=replace-with-a-local-secret
AI_MODEL=replace-with-a-chat-model
```

The server calls `<AI_PROVIDER_BASE_URL>/chat/completions` with a 20-second timeout. Provider failures fall back to the sample response. The assistant sends only the question and the hard-coded sample project snapshot; it does not read organization records.

## What is implemented

- Responsive App Router dashboard with overview, sample projects, tasks, team activity, and a role-aware navigation preview.
- In-memory demo role switcher for platform admin, organization owner, project manager, team member, and auditor personas.
- Project assistant with streamed/progressive output, cancellation, conversation history for the current page session, source links, error state, and helpful/not-helpful plus correction controls.
- Validated `POST /api/assistant` endpoint with a deterministic fallback and optional server-side OpenAI-compatible provider call.
- Reduced-motion support, keyboard focus styling, skip navigation, form labels, and narrow-screen navigation.

See [docs/PROJECT_STRUCTURE.md](docs/PROJECT_STRUCTURE.md) for a folder and request-flow overview.

## Boundaries and production follow-up

This repository currently contains a UI/AI-assistant prototype only. The sample role selector is not authentication, and client-side role filtering is not authorization. Do not connect real tenant data until the Express API authenticates every request, derives organization membership from a verified session, and authorizes each resource access. The assistant route is intentionally limited to static sample data; add the same server-side authorization before grounding it in real records.

The sample dashboard data and assistant references are hard-coded for demonstration. Assistant feedback and corrections remain in local UI state and are not persisted or sent to a provider. No PostgreSQL, Redis, Express service, FastAPI service, invitations, file storage, workflow engine, or audit-log persistence is implemented yet.

Before production, add server-backed session/refresh/revocation, resource-level RBAC, organization isolation tests, persistent feedback with consent and retention rules, provider allowlisting and rate limits, audit trails, and the remaining project-brief services. Keep AI optional: normal project and task workflows must remain available when the provider is disabled.

## Quality checks

```bash
npm run lint
npm run build
```

The dashboard uses illustrative sample dates and names. Do not interpret its metrics as live organization analytics.
