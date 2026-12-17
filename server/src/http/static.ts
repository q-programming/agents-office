import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import type { ServerResponse } from 'node:http';
import { HttpStatus } from './status.js';

const ONE_YEAR_SECONDS = 31_536_000;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const CONTENT_SECURITY_POLICY =
  "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";
const SECURITY_HEADERS = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/** Serves the built web app from `webDir`, falling back to index.html and refusing paths outside the directory. */
export async function serveStatic(
  webDir: string,
  url: string,
  response: ServerResponse,
): Promise<void> {
  let requested: string;
  try {
    requested = decodeURIComponent(url.split('?')[0] ?? '/');
  } catch {
    response.writeHead(HttpStatus.BadRequest, SECURITY_HEADERS).end();
    return;
  }
  if (requested.includes('\0')) {
    response.writeHead(HttpStatus.BadRequest, SECURITY_HEADERS).end();
    return;
  }
  if (extname(requested) === '.map') {
    response.writeHead(HttpStatus.NotFound, SECURITY_HEADERS).end();
    return;
  }
  const root = resolve(webDir);
  let file = resolve(root, `.${sep}${requested === '/' ? 'index.html' : requested}`);
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(HttpStatus.Forbidden, SECURITY_HEADERS).end();
    return;
  }
  if (!(await isFile(file))) {
    file = join(root, 'index.html');
  }
  try {
    const data = await readFile(file);
    const extension = extname(file);
    response.writeHead(HttpStatus.Ok, {
      'Content-Type': MIME_TYPES[extension] ?? 'application/octet-stream',
      'Cache-Control':
        extension === '.html' ? 'no-cache' : `public, max-age=${ONE_YEAR_SECONDS}, immutable`,
      ...SECURITY_HEADERS,
    });
    response.end(data);
  } catch {
    response
      .writeHead(HttpStatus.NotFound, SECURITY_HEADERS)
      .end('UI not built. Run: npm run build');
  }
}
