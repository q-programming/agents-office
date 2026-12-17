import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { hostnameOf, isAuthorized, isHostAllowed } from '../../src/http/security.js';

const req = (headers: Record<string, string>): IncomingMessage =>
  ({ headers }) as unknown as IncomingMessage;

describe('security', () => {
  it('extracts hostnames without ports, keeping IPv6 brackets', () => {
    expect(hostnameOf('Localhost:3333')).toBe('localhost');
    expect(hostnameOf('[::1]:3333')).toBe('[::1]');
  });

  it('allows loopback and configured hosts only', () => {
    expect(isHostAllowed(req({ host: '127.0.0.1:3333' }), [])).toBe(true);
    expect(isHostAllowed(req({ host: 'evil.test' }), [])).toBe(false);
    expect(isHostAllowed(req({ host: 'office.lan:80' }), ['office.lan'])).toBe(true);
    expect(isHostAllowed(req({}), [])).toBe(false);
  });

  it('checks the bearer token', () => {
    expect(isAuthorized(req({ authorization: 'Bearer secret' }), 'secret')).toBe(true);
    expect(isAuthorized(req({ authorization: 'Bearer nope' }), 'secret')).toBe(false);
    expect(isAuthorized(req({ authorization: 'secret' }), 'secret')).toBe(false);
    expect(isAuthorized(req({}), 'secret')).toBe(false);
  });
});
