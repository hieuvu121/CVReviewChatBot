import type { Request } from 'express';

/** The first address of a comma-separated forwarding header. */
function firstAddress(header: string | string[] | undefined): string | undefined {
  const value = Array.isArray(header) ? header[0] : header;
  const first = value?.split(',')[0]?.trim();
  return first === '' ? undefined : first;
}

/**
 * The caller's IP, for rate limiting only; never logged. On Vercel (`VERCEL=1`) the platform
 * overwrites the forwarding headers, so they cannot be spoofed. Elsewhere (local, Docker)
 * those headers come from the client, so the socket address is used instead.
 */
export function clientIp(request: Request, env: Record<string, string | undefined>): string {
  if (env.VERCEL === '1') {
    const forwarded =
      firstAddress(request.headers['x-vercel-forwarded-for']) ??
      firstAddress(request.headers['x-forwarded-for']);
    if (forwarded) return forwarded;
  }
  return request.socket.remoteAddress ?? 'unknown';
}
