# Frontend (Console) — Agent Rules

> Extends the root [AGENTS.md](../AGENTS.md). Read the root document first for project-wide rules.
>
> **The Console is the frontend for everything**: It serves all user journeys—student/attendee event discovery, registration, and ticketing alongside club organizer event management, approval workflows, and faculty administration—with the server-side BFF layer embedded directly in the Next.js runtime.

---

## Stack

| Technology | Version | Purpose |
| --- | --- | --- |
| **Next.js** | 16.3 (App Router, `standalone` output) | Framework |
| **React** | 19.2 | UI Library |
| **TypeScript** | 5.x (strict mode) | Language |
| **Tailwind CSS** | 4.x (via `@tailwindcss/postcss`) | Styling |
| **Zod** | 4.x | Schema validation |
| **React Hook Form** | 7.x + `@hookform/resolvers` | Form management |
| **Axios** | 1.x | HTTP client (BFF → external APIs) |
| **Lucide React** | 1.x | Icons (exclusive — no other icon library) |
| **clsx + tailwind-merge** | Latest | Conditional class composition |

> **⚠️ Next.js 16 has breaking changes compared to earlier versions.** When unsure about APIs, consult `node_modules/next/dist/docs/` or the Next.js 16 documentation. Do not assume Next.js 14/15 patterns work unchanged.

---

## Color Palette — MANDATORY

Use the semantic variables in `public/brand.css` and their Tailwind mappings in `app/globals.css`. Use `bg-background text-foreground` for the canvas, `bg-card text-card-foreground` for a raised surface, and `bg-primary text-primary-foreground` for a primary action. Use semantic status variables with explicit labels and give interactive controls a visible `outline-ring` focus state.

## Typography

| Font | CSS variable | Class | Usage |
| --- | --- | --- | --- |
| Inter | `--font-inter` | `font-sans` | Body text, controls, labels, and navigation |
| Space Grotesk | `--font-space-grotesk` | `font-display` | Headings, dates, and prominent figures |

Both fonts load in `app/layout.tsx` via `next/font/google`. Update the design specification and the layout when adding a font.

---

## Directory Structure

```text
frontend/
├── app/                    ← Next.js App Router (pages, layouts, route handlers)
│   ├── globals.css         ← Global styles, CSS variables, font-face declarations
│   ├── layout.tsx          ← Root layout (fonts, metadata, body classes)
│   ├── page.tsx            ← Homepage
│   ├── favicon.ico         ← Site favicon
│   ├── icon.png            ← PWA icon (192x192)
│   ├── apple-icon.png      ← Apple touch icon (180x180)
│   └── api/                ← Next.js Route Handlers (BFF API endpoints)
│
├── src/
│   └── bff/                ← Backend-for-Frontend layer (server-side only)
│       ├── auth/           ← Session management, auth context helpers
│       ├── clients/        ← gRPC client WRAPPERS (typed TS interfaces)
│       └── mappers/        ← Proto → UI model transformers
│
├── public/                 ← Static assets served at root URL
│   ├── fonts/              ← Custom font files (Aalto Display OTF)
│   ├── logos/              ← Brand logos (RVCE, Coding Club — blush & white variants)
│   ├── favicon.ico         ← Fallback favicon
│   └── icon-512.png        ← Large PWA icon (512x512)
│
├── Dockerfile              ← Multi-stage Docker build (node:22-alpine, standalone)
├── package.json
├── tsconfig.json           ← Strict mode, path alias @/ → frontend/
├── next.config.ts          ← output: "standalone"
├── eslint.config.mjs
└── postcss.config.mjs
```

### Rules

1. **Pages & Route Zones**: All routes live under `app/` using Next.js App Router route groups:
   - `app/(public)/`: Public event discovery, event details, attendee ticketing, and pass retrieval.
   - `app/(manage)/`: Organizer and administrative console (event creation, attendee lists, QR check-in, approvals).
   - Use folder-based routing with `page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`.
2. **Components**: Shared UI components live under `src/components/`. Group by domain (e.g., `components/events/`, `components/auth/`, `components/console/`). All UI components must have companion Storybook stories (`.stories.tsx`).
3. **BFF Layer**: All backend communication logic lives in `src/bff/`. The BFF is server-side only — never import from `src/bff/` in client components.
4. **No Direct Protobuf**: Frontend must NEVER import raw `.proto` generated types. Use typed wrapper clients in `src/bff/clients/` that expose clean TypeScript interfaces. Data transformation happens in `src/bff/mappers/`.
5. **Static Assets**: All images, fonts, and media go in `public/`. Use Next.js `<Image>` component for optimized image rendering.
6. **Path Aliases**: Use `@/` for absolute imports (configured in `tsconfig.json`).
7. **Environment Variables & Public Repo Security**: Never commit `.env` or `.env.local`. Document all required keys in `frontend/.env.example` with dummy placeholders. Client-exposed variables must be prefixed with `NEXT_PUBLIC_` and must NEVER contain secrets or private tokens.
8. **Authentication & Open-Source Dev Mock Mode**: Google OAuth institutional verification is encapsulated in `src/bff/auth/`. For frictionless open-source local testing without requiring personal Google Cloud credentials, Dev Mock Auth (`/api/auth/mock` and `<DevAuthPanel />`) is active when `NODE_ENV !== "production"`.

---

## Component Conventions

### Server vs. Client Components
- **Default to Server Components.** Only add `"use client"` when you need:
  - Browser APIs (`window`, `document`, `localStorage`)
  - React hooks (`useState`, `useEffect`, `useRef`)
  - Event handlers (`onClick`, `onChange`, `onSubmit`)
  - Third-party client-only libraries
- **Never make a component client-side just for data fetching.** Use Server Components or Server Actions.

### Component Structure
```tsx
// 1. Directive (only if needed)
"use client";

// 2. Imports
import React from "react";
import { cn } from "@/lib/utils";  // clsx + tailwind-merge helper

// 3. Types
interface EventCardProps {
  title: string;
  date: string;
  className?: string;
}

// 4. Component
export function EventCard({ title, date, className }: EventCardProps) {
  return (
    <div className={cn("rounded-xl bg-card p-6", className)}>
      <h3 className="font-display text-2xl text-card-foreground">{title}</h3>
      <p className="text-muted-foreground">{date}</p>
    </div>
  );
}
```

### Storybook Stories (MANDATORY for all UI Components)
- Every reusable component in `src/components/ui/` or `src/components/` MUST have a co-located Storybook story file (`<ComponentName>.stories.tsx`).
- Stories must document:
  1. All component variants (`primary`, `outline`, `ghost`, etc.)
  2. All size variants (`sm`, `md`, `lg`)
  3. Interactive states (`hover`, `focus`, `isLoading`, `disabled`)
  4. Proper contrast on paper and any applicable dark surface.
- Run local Storybook dev server with `npm run storybook`.
- Test static Storybook production build with `npm run build:storybook`.

### Forms
- Always use `react-hook-form` with `zod` schemas for validation.
- Define Zod schemas in the same file or a co-located `schema.ts`.
- Use `@hookform/resolvers/zod` to connect Zod schemas to React Hook Form.

---

## Build & Quality

| Command | Purpose |
| --- | --- |
| `npm run dev` | Local development server |
| `npm run build` | Production build (must pass before PR merge) |
| `npm run storybook` | Run Storybook development environment on port 6006 |
| `npm run build:storybook` | Build static Storybook into `public/storybook` (served at `/storybook`) |
| `npm run lint` | ESLint checks (must pass before PR merge) |
| `npm start` | Start production server (standalone mode) |

- **All PRs modifying frontend code must include desktop AND mobile screenshots.**
- **All PRs adding or modifying UI components must include a companion Storybook story file.**
- The Docker build uses `output: "standalone"` — the container runs a minimal Node.js server, not the full `node_modules`.


<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
