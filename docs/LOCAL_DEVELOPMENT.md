# Run RVCE Events locally

Use Java 21, Node.js 22, and PostgreSQL 17. Gradle wrapper scripts in the repository use Gradle 8.10.2. Liquibase creates and migrates the database when the backend starts.

## Start the application

1. Create an empty local PostgreSQL database and a user that can create tables in it. If Docker is available, you can instead start the database service from the Compose file.

   ```bash
   docker run --rm --name rvce-events-dev-db -p 127.0.0.1:5432:5432 \
     -e POSTGRES_DB=rvce_events -e POSTGRES_USER=rvce_events_app \
     -e POSTGRES_PASSWORD='<your-local-database-password>' postgres:17-alpine
   ```

2. Start the backend from the repository root. Set the datasource variables to match your local database. The backend exposes health at `http://127.0.0.1:8080/actuator/health`, and the BFF calls it over private gRPC on port 9090.

   ```bash
   export SPRING_PROFILES_ACTIVE=development
   export SPRING_DATASOURCE_URL=jdbc:postgresql://127.0.0.1:5432/rvce_events
   export SPRING_DATASOURCE_USERNAME=rvce_events_app
   export SPRING_DATASOURCE_PASSWORD='<your-local-database-password>'
   export APP_PUBLIC_URL=http://localhost:3000
   export SERVER_ADDRESS=127.0.0.1
   ./gradlew :backend:service:bootRun
   ```

3. Start the console in another terminal.

   ```bash
   cd frontend
   npm ci
   npm run dev -- --hostname 127.0.0.1
   ```

The development profile seeds three sample events and a club workspace. Use the development-only club account `demo-club` with password `rvce-demo-club-2026` at `/club/login`. The development admin at `/admin/login` uses `demo-admin` and `rvce-demo-admin-2026`. Enter `/api/auth/mock?profile=student` to sign in as the sample student and `/api/auth/mock?profile=faculty&returnTo=/counselor/dashboard` for the assigned counselor. The mock endpoint is disabled in production. Sample account access is restricted to a local backend profile.

A club can publish an event, then set a username and password in its Scanner access section. Give the volunteer the published event slug and those credentials for `/scanner`. Waitlisted or unpaid tickets become scannable only once they are confirmed.

## Test

```bash
# Run Kotlin checks from the repository root.
./gradlew :backend:service:check

# Start Next dev with extra test identities for the concurrent reservation check.
cd frontend
RVCE_TEST_FIXTURES=true npm run dev -- --hostname 127.0.0.1 --port 3208
```

With the backend and console running, use a second terminal.

```bash
RVCE_BASE_URL=http://127.0.0.1:3208 python3 tests/smoke-python/platform_smoke.py
cd frontend
npm test
npm run lint
npm run build
npx playwright install chromium
NODE_PATH="$PWD/node_modules" RVCE_BASE_URL=http://127.0.0.1:3208 \
  RVCE_TEST_CLUB_USERNAME=demo-club RVCE_TEST_CLUB_PASSWORD=rvce-demo-club-2026 \
  RVCE_TEST_ADMIN_USERNAME=demo-admin RVCE_TEST_ADMIN_PASSWORD=rvce-demo-admin-2026 \
  npx playwright test -c ../tests/playwright/playwright.config.ts
```

A separate load check starts 500 independent student registrations together and verifies the seat limit through the API.

```bash
RVCE_BASE_URL=http://127.0.0.1:3208 RVCE_TEST_CLUB_USERNAME=demo-club \
  RVCE_TEST_CLUB_PASSWORD=rvce-demo-club-2026 node tests/playwright/capacity-load.mjs
```

The default event has 20 seats. Set `RVCE_LOAD_CAPACITY=500` to measure a burst where all 500 students receive a seat. To run Playwright or the load check against a locally built production-mode frontend, point `RVCE_BASE_URL` at that server and `RVCE_FIXTURE_BASE_URL` at the dev console with test fixtures enabled. Use `localhost` for both URLs so the browser accepts secure session cookies over loopback HTTP. Give both consoles the same local session signing key. The fixture console issues the student session cookie. The production-mode console handles all tested platform actions.

The environment variables above identify local fixtures. Use a disposable database for browser and load tests. These tests create events and attendance records.

## Deployment configuration

Use the example settings in [deploy/server.env.example](../deploy/server.env.example) to create an ignored `server.env` on the deployment host. Build both images from the repository root using `frontend/Dockerfile` and `backend/service/Dockerfile`. The production Compose project starts the console, Kotlin platform, and PostgreSQL with separate persistent database and upload volumes.

Production needs an RVCE-authorized Google OAuth client with `/api/auth/callback/google` registered on the deployed origin, a session secret, a shared RPC credential, and a retained ledger signing secret. Set both admin bootstrap variables for the first run. Enable notifications after setting a verified SMTP sender and testing delivery. The backend queues notifications durably when SMTP is disabled. Keep the ledger signing key available for verifying previously issued transcripts.

Academic transcripts show each verified award and reporting periods grouped by its India Standard Time date. An administrator can set an assigned student's requirement to 75 points for verified lateral entry.
