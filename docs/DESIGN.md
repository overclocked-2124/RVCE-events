# RVCE Events — Technology Stack

## Purpose

RVCE Events is a self-hosted event management platform for RVCE. The application is designed to run reliably on infrastructure owned and managed by the project team, without depending on a particular cloud provider or paid hosting platform.

## Application Stack

| Area | Technology | Role |
| --- | --- | --- |
| **Console (Frontend)** | TypeScript, React 19, Next.js 16 | Unified web frontend for attendees, organizers, and administrators |
| **BFF Layer** | Next.js App Router (Server-side) | Institutional OAuth gatekeeper, session encryption, data aggregation, and gRPC translation |
| **Backend Service** | Kotlin on Java 21 (Temurin) | Application domain logic packaged as a modular monolith (`backend/service/`) |
| **Backend Framework** | Spring Boot 3.x | Dependency injection, transactions, event publishing, and gRPC server runtime |
| **API Contract** | Protocol Buffers | Strongly typed service and message definitions in `api/proto/` |
| **API Transport** | gRPC | High-performance binary communication between BFF and Backend Service |
| **Database** | PostgreSQL 17 | Relational persistence with domain-scoped tables |
| **Database Migrations** | Liquibase Community Edition | Versioned and repeatable schema migrations |
| **Persistence** | JPA / Spring Data | Standard entity persistence and repository interfaces |
| **Complex Queries** | Native SQL | Performance-critical or PostgreSQL-specific queries |
| **Background Processing** | Spring Application Events & Transactional Outbox | In-process decoupled domain events; cleanly extensible to dedicated worker containers ("and more if required") |
| **Styling & Design System** | Tailwind CSS v4 | Campus Field Notes semantic tokens shared with Base UI and shadcn primitives |
| **Build System** | Gradle (Kotlin DSL) / npm | Builds, dependency management, code generation, and test orchestration |

## Testing Strategy

- **Kotlin/JVM tests**: Unit and integration tests for backend domain logic and gRPC endpoints.
- **Storybook & React tests**: Mandatory Storybook stories (`.stories.tsx`) for UI components, plus component tests.
- **Playwright**: Browser-level end-to-end user journeys (authentication, event registration, check-in).
- **Python smoke tests**: Lightweight deployment verification and endpoint health checks.

## Infrastructure & Deployment Scope

The platform is designed for self-hosted execution via Docker Compose:
- **Loopback isolation**: Only the Next.js Console/BFF binds to the host loopback interface (`127.0.0.1:3000`).
- **Private network**: Backend Service and PostgreSQL are not exposed to the public network.
- **Memory efficiency**: Running a single backend JVM container alongside Next.js and PostgreSQL fits comfortably within modest VPS constraints (~1GB total RAM footprint vs. ~4GB for multi-JVM setups).

## Initial Architectural Principles

- **Console is the frontend for everything**: All user roles (attendees, club leads, faculty admins) share a unified design system and Next.js frontend with role-gated routes.
- **Keep gRPC at the backend boundary**: Frontend UI components never import raw protobuf stubs; all interactions go through typed BFF wrappers.
- **Modular Monolith first**: Strong package boundaries in Kotlin keep domains decoupled without distributed systems overhead.
- **Liquibase for all database changes**: No manual DDL; all schema modifications are versioned and audited.
- **Zero secrets in code**: Strict open-source security compliance; all credentials injected via runtime environment variables.

## AICTE Frontend Direction

- **Product and users**: Student AICTE portfolios and counselor review workflows for RVCE undergraduates and faculty proctors. Students need to understand earned points and evidence; counselors need to review assigned records and record or reverse clearance.
- **Direction**: Quiet, legible, accountable. Use paper surfaces to separate grouped records, Space Grotesk for titles and point totals, and Inter for interface text.
- **Layout**: Left-aligned page titles and task-first sections. Student progress leads into categorized totals and a dated ledger. Counselor views prioritize a searchable proctee list with an expanded ledger for the selected student. On narrow screens, records become stacked rows while keeping the primary action visible.
- **Spacing and interaction**: Use a consistent 4px spacing base, restrained borders, visible keyboard focus, and sentence-case actions. Clearance changes must describe the current state and the reversible action. Avoid decorative charts; the progress bar maps directly to the 100-point target.
- **Signature element**: A compact points-to-target meter paired with the exact number of verified points, so progress remains understandable without relying on color.

## Campus Field Notes

Campus Field Notes is **editorial, grounded, and practical**. Students should find an event and register from a phone. Clubs need an orderly workspace for forms and attendee lists. Volunteers need clear, immediate feedback at the door.

We compared a warm pine noticeboard, a cool blue civic directory, and a sandstone archive. Pine gives the public pages a recognizable accent and keeps long lists, reports, and forms on quiet surfaces. Event posters contribute their own color. The date strip carries the same hierarchy when a club publishes without a poster.

Warm paper frames the app, with ink for reading and pine for primary actions. Amber is reserved for date markers and deliberate highlights. Space Grotesk sets headings, dates, and figures, while Inter handles body text and controls. Layouts share a 4px spacing base and expand from a single phone column into aligned content and action columns. The date strip links discovery, agendas, and tickets. Motion confirms a press, opens a panel, or acknowledges a completed action. Keyboard focus stays immediate, and reduced-motion settings remove travel and scale.

### Institutional reporting

The reporting workspace helps administrators select an India Standard Time window and export campus activity totals for accreditation. Space Grotesk heads the report and aligns tabular figures. Inter labels controls. A date band above a ruled ledger keeps each number attached to its reporting window. Controls wrap on small screens. Inline validation and a restrained pending state provide feedback.
