# Clinic Suite Playwright harness

This workspace tests the real local Clinic Suite stack with Playwright and TypeScript. It keeps browser dependencies, test artifacts, Auth0 state, and recordings separate from the two application workspaces.

## First-time setup

```bash
cd e2e
cp .env.example .env
npm install
npm run install:browsers
npm run stack:up
```

`stack:up` starts Postgres and the API in Docker. Playwright starts and stops the portal and landing Next.js development servers around browser runs, using their existing local environment files.

The stack should then be available at:

- Portal: `http://localhost:3000`
- Landing site: `http://localhost:3001`
- API: `http://localhost:8082/api` (the harness avoids the repository's usual `8080` host port so local tunnels/tools can coexist)

Check it with `npm run stack:status`.

## Capture a local staff login

```bash
npm run auth:capture
```

A Chromium window opens and the portal dev server starts automatically. Complete Auth0 login normally. The resulting browser state is saved to `.auth/staff.json`, which is gitignored and may contain sensitive session tokens. Re-run this command whenever the session expires.

## Run tests

```bash
npm test                 # API + landing + authenticated portal smoke coverage
npm run test:landing
npm run test:portal
npm run test:api
npm run test:ui          # Playwright's interactive test runner
```

Normal smoke tests avoid writes. To exercise scenarios that intentionally create local data:

```bash
npm run test:writes
```

Use a disposable/local database for write scenarios. Generated names and emails contain an `E2E` marker so they are easy to identify.

## Record user guides

```bash
npm run record:walkthroughs
```

The `walkthroughs` project runs slowly enough to follow and always records video. Videos, traces, screenshots, JUnit results, and the HTML report are written under `artifacts/`. Open the latest report with `npm run report`.

Add future guides under `walkthroughs/`; keep assertions in them so a recording is produced only from a functioning workflow. Add functional coverage under `tests/`, with page-level operations in `pages/`.

## Continuous production feedback

Run the same read-only production monitor locally:

```bash
npm run test:production
npm run feedback:build
```

It checks production availability, runtime/network errors, desktop/mobile overflow, page structure, touch-target sizing, and Axe WCAG findings without submitting forms. See [PRODUCTION_FEEDBACK_LOOP.md](./PRODUCTION_FEEDBACK_LOOP.md) for the GitHub Actions loop, issue reconciliation, safety boundary, and repository setup.

## Useful environment controls

- `E2E_VIDEO=on` records every regular test; the default retains video only for failures.
- `E2E_ALLOW_WRITES=true` enables tests tagged `@write`.
- `E2E_STRICT_CONSOLE=true` fails tests on captured browser errors or HTTP 5xx responses.
- `E2E_WALKTHROUGH_DELAY_MS=900` controls recorded-guide pacing.

The harness attaches browser console errors, uncaught page errors, and HTTP 5xx responses to each affected test report for diagnosis.
