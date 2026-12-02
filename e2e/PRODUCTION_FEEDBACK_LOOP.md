# Production quality feedback loop

The automation is deliberately split into detection, evidence, prioritization, and reviewed delivery:

1. `Clinic Suite CI` validates the backend build, executes backend tests, validates portal lint/build and landing build, and runs local API/landing Playwright flows on pull requests and `main`.
2. Existing production deployment workflows publish only committed code. Configure the repository ruleset so `Clinic Suite CI` is a required check before merging to `main`.
3. `Production Feedback Loop` runs after production deployments and every 30 minutes. It is read-only: it checks availability, browser/runtime errors, responsive overflow, semantic structure, control target size, and WCAG Axe findings.
4. Every run retains an HTML report, JUnit output, traces, screenshots, failure video, browser diagnostics, and structured UX findings for 30 days.
5. The workflow maintains two deduplicated GitHub issues: a production incident issue and a UX improvement issue. It updates findings only when their fingerprint changes and closes issues when production recovers.

## Safety boundary

The monitor does not submit forms or mutate production data. Automated code changes should be made on a branch and proposed as a pull request. CI and the same production monitor then verify the change. Direct autonomous writes to `main`, the production database, or production configuration are intentionally excluded.

## Repository configuration

Defaults work with the current public endpoints. They can be overridden with repository variables:

- `E2E_PRODUCTION_LANDING_URL`
- `E2E_PRODUCTION_PORTAL_URL`
- `E2E_PRODUCTION_API_URL`

Enable Issues for the repository and allow Actions to create issues. Add `Clinic Suite CI` as a required status check in the `main` branch ruleset.

The repository has known legacy backend-test compile drift. CI runs and reports it without blocking by default while still hard-gating the API build. After repairing that drift, set repository variable `ENFORCE_BACKEND_TESTS=true`; backend test failures then become blocking.

## Authenticated production coverage

The initial production monitor validates the public site, API boundary, and portal availability without storing a staff login. Full staff workflows should use a dedicated least-privilege synthetic Auth0 account with no access to real patient records. Add its credentials as GitHub environment secrets only after the account and a synthetic tenant/data partition exist; never reuse a human administrator account.
