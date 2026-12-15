const http = require('node:http');
const https = require('node:https');

const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const loopbackAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const forwardedHeaders = ['accept', 'authorization', 'content-type', 'content-length'];

function jsonError(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify({ success: false, statusCode: status, message }));
}

function isLocalRequest(req) {
  if (!loopbackAddresses.has(req.socket.remoteAddress)) return false;
  const host = req.headers.host;
  if (!host) return false;
  try {
    const local = new URL(`http://${host}`);
    return (
      loopbackHosts.has(local.hostname) &&
      (!req.headers.origin || req.headers.origin === local.origin)
    );
  } catch {
    return false;
  }
}

/** Same-origin development bridge to one configured backend. */
function createLocalApiProxy(apiUrl) {
  const base = new URL(apiUrl);
  if (
    !['http:', 'https:'].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    base.pathname !== '/'
  ) {
    throw new Error(
      'EXPO_PUBLIC_API_URL must be an HTTP(S) origin when the local API proxy is enabled.',
    );
  }
  const transport = base.protocol === 'https:' ? https : http;

  return (req, res, next) => {
    if (!req.url?.startsWith('/api/')) return next();
    if (!isLocalRequest(req))
      return jsonError(res, 403, 'Proxy API chỉ nhận request từ localhost.');

    const target = new URL(req.url, base);
    if (target.origin !== base.origin || !target.pathname.startsWith('/api/')) {
      return jsonError(res, 400, 'Đường dẫn API không hợp lệ.');
    }

    const headers = {};
    for (const name of forwardedHeaders) {
      if (req.headers[name]) headers[name] = req.headers[name];
    }
    const upstream = transport.request(target, { method: req.method, headers }, (response) => {
      res.writeHead(response.statusCode ?? 502, {
        'Content-Type': response.headers['content-type'] ?? 'application/json',
        'Cache-Control': 'no-store',
      });
      response.on('error', () => res.destroy());
      response.pipe(res);
    });
    upstream.setTimeout(15_000, () => upstream.destroy());
    upstream.on('error', () => {
      if (res.headersSent) res.destroy();
      else if (!res.destroyed) jsonError(res, 502, 'Không kết nối được tới backend.');
    });
    res.on('close', () => {
      if (!res.writableFinished) upstream.destroy();
    });
    req.pipe(upstream);
  };
}

module.exports = { createLocalApiProxy };
