import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

const LOOPBACK_HOSTNAMES: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]']);

function tokensMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** True when the request carries `Authorization: Bearer <token>` with the expected token. */
export function isAuthorized(request: IncomingMessage, token: string): boolean {
  const header = request.headers.authorization ?? '';
  return header.startsWith('Bearer ') && tokensMatch(header.slice('Bearer '.length), token);
}

/** Strips the optional port from a Host header value; IPv6 literals keep their brackets. */
export function hostnameOf(host: string): string {
  const value = host.trim().toLowerCase();
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    return end === -1 ? value : value.slice(0, end + 1);
  }
  return value.split(':')[0] ?? '';
}

/** Blocks DNS rebinding: a rebound page still sends its attacker-controlled name in Host. */
export function isHostAllowed(request: IncomingMessage, extraHosts: readonly string[]): boolean {
  const host = request.headers.host;
  if (!host) {
    return false;
  }
  const name = hostnameOf(host);
  return LOOPBACK_HOSTNAMES.has(name) || extraHosts.includes(name);
}
