import { setTimeout } from 'node:timers/promises';

const port = process.env.E2E_API_PORT ?? '8082';
const endpoint = 'http://127.0.0.1:' + port + '/health/e2e';
const deadline = Date.now() + 60_000;

while (Date.now() < deadline) {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(1500), redirect: 'error' });
    if (response.ok && (await response.json()).environment === 'e2e') {
      console.log('Disposable Clinic API and Postgres are ready.');
      process.exit(0);
    }
  } catch {
    // The server may not be listening while it initializes the database.
  }
  await setTimeout(750);
}

console.error('The disposable Clinic API did not report readiness. Inspect the Compose API and database logs.');
process.exitCode = 1;
