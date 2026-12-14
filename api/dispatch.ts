import type { IncomingMessage, ServerResponse } from 'node:http';
import app from '../server.ts';

export default function dispatch(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  // Preserve the original endpoint when the runtime exposes it, otherwise use the rewrite.
  if (url.pathname === '/api/dispatch') {
    const route = url.searchParams.get('studioRoute') ?? '';
    if (!/^(auth|api|privacy)\/[a-z-]+(?:\/[a-z-]+)?$/.test(route) || route === 'api/dispatch') {
      res.statusCode = 404;
      res.end();
      return;
    }
    url.pathname = '/' + route;
  }
  url.searchParams.delete('studioRoute');
  req.url = url.pathname + url.search;
  app(req, res);
}
