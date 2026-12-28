import type { IncomingMessage, ServerResponse } from 'node:http';

// This password is public by design. Only configure the shared Reelwise demo account.
export default function reelwiseLogin(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.writeHead(405, { Allow: 'POST' }).end();
    return;
  }

  const password = process.env.REELWISE_PUBLIC_DEMO_PASSWORD;
  if (!password) {
    res.writeHead(503).end();
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ email: 'reelwise-demo@example.com', password }));
}
