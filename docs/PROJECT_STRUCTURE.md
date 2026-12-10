# WorkSphere Project Structure

WorkSphere is currently a single Next.js application. It is not a monorepo.

```text
WorkSphere/
├── src/
│   ├── app/
│   │   ├── api/assistant/route.ts  # Assistant HTTP endpoint
│   │   ├── page.tsx                # Dashboard entry screen
│   │   ├── layout.tsx              # Shared HTML layout
│   │   ├── providers.tsx           # TanStack Query provider
│   │   ├── globals.css             # Global and responsive styles
│   │   └── favicon.ico             # Browser tab icon
│   └── lib/
│       └── assistant.ts            # Demo project snapshot and answers
├── tests/
│   └── assistant.test.mjs          # Assistant fallback tests
├── docs/
│   └── PROJECT_STRUCTURE.md
├── public/                         # Public static files
├── .env.example                    # Safe environment variable names
├── package.json                    # Scripts and dependencies
├── package-lock.json               # Exact dependency versions
├── tsconfig.json                   # TypeScript configuration
├── next.config.ts                  # Next.js configuration
├── eslint.config.mjs               # ESLint configuration
└── README.md                       # Setup and project overview
```

## Source flow

```text
Browser
  -> src/app/page.tsx
  -> POST /api/assistant
  -> src/app/api/assistant/route.ts
  -> OpenAI-compatible provider or demo fallback
  -> streamed response in the dashboard
```

## Folder ownership

- `src/app/` contains Next.js pages, layouts, routes, and app-level providers.
- `src/lib/` contains shared TypeScript helpers and demo/domain data.
- `tests/` contains automated tests.
- `docs/` contains human-readable project documentation.
- `public/` contains assets served directly by Next.js.
