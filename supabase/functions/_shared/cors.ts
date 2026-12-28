export function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowedOrigin = origin && (origin.startsWith('https://') || origin.startsWith('http://localhost'))
    ? origin
    : '*';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
  };
}
