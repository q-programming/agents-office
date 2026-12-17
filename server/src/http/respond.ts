import type { IncomingMessage, ServerResponse } from 'node:http';
import type { HttpStatus } from './status.js';

const MAX_BODY_BYTES = 512 * 1024;

/** Writes an uncached JSON response. */
export function sendJson(response: ServerResponse, status: HttpStatus, body: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

/** Reads the request body as UTF-8; resolves to undefined when it exceeds the size limit. */
export async function readBody(request: IncomingMessage): Promise<string | undefined> {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      return undefined;
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}
