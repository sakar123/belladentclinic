export function localApiBaseUrl() {
  const port = process.env.E2E_API_PORT ?? '8082';
  return (process.env.E2E_API_URL ?? 'http://localhost:' + port + '/api').replace(/\/+$/, '');
}
