import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

export function webRoot(): string {
  const override = process.env.SALESOS_GRANTS_WEB_DIR;
  if (override) return path.resolve(override);
  // lib/api/static.js → ../../web
  return path.resolve(__dirname, '..', '..', 'web');
}

function contentType(file: string): string {
  return MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/** Map a request path to a file under web/, or null if it is not a static asset. */
export function resolveStatic(urlPath: string): string | null {
  const root = webRoot();
  if (!fs.existsSync(root)) return null;
  let rel = urlPath.split('?')[0];
  if (rel === '/' || rel === '' || rel === '/app' || rel === '/console') rel = '/index.html';
  // A malformed escape (`/%zz`) used to throw out of `decodeURIComponent`, which
  // became a 500 for a client-side mistake. It means "no such asset", so say so.
  let decoded: string;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return null;
  }
  const resolved = path.resolve(root, decoded.replace(/^\//, ''));
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  try {
    const realRoot = fs.realpathSync(root);
    const realTarget = fs.realpathSync(resolved);
    if (realTarget === realRoot || !realTarget.startsWith(realRoot + path.sep)) return null;
    if (!fs.statSync(realTarget).isFile()) return null;
    return realTarget;
  } catch {
    return null;
  }
}

export function sendFile(
  res: http.ServerResponse,
  file: string,
  extra: Record<string, string> = {},
  headOnly = false,
): void {
  // Static assets are same-origin and do not need wildcard CORS. More
  // importantly, emitting `*` here would override the server's exact-origin
  // policy on a public deployment. Stream the file so the console's audio/image
  // assets do not block the event loop or require a full in-memory copy.
  const stat = fs.statSync(file);
  const headers: Record<string, string> = {
    'Content-Type': contentType(file),
    'Content-Length': String(stat.size),
    'Cache-Control': 'no-cache',
    ...extra,
  };
  res.writeHead(200, headers);
  if (headOnly) {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}
