import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type RequestHandler } from 'express';
import { OAuth2Client } from 'google-auth-library';

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const sessionSecret = process.env.AUTH_SESSION_SECRET ?? '';
const origin = new URL(process.env.AUTH_ORIGIN ?? 'http://localhost:3000').origin;
// Select a registered origin by exact host. Each session stays on the host that started sign-in.
const authOrigins = [origin, ...(process.env.AUTH_ADDITIONAL_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)];
const originByHost = new Map(authOrigins.map(value => {
  const url = new URL(value);
  return [url.host, url.origin];
}));
function requestOrigin(req: Request) {
  return originByHost.get((req.get('host') ?? '').toLowerCase()) ?? origin;
}
function callbackFor(req: Request) {
  return `${requestOrigin(req)}/auth/google/callback`;
}
const google = clientId && clientSecret && Buffer.byteLength(sessionSecret) >= 32
  ? new OAuth2Client(clientId, clientSecret)
  : null;
const sessionCookie = 'saya_session';
const oauthCookie = 'saya_oauth';
const cookieOptions = { httpOnly: true, sameSite: 'lax' as const, secure: origin.startsWith('https:'), path: '/' };
const oauthOptions = { ...cookieOptions, path: '/auth/google' };

function sign(name: string, value: string) {
  return createHmac('sha256', sessionSecret).update(`${name}:${value}`).digest('base64url');
}

function seal(name: string, value: string, lifetime: number) {
  const payload = Buffer.from(JSON.stringify({ value, expires: Date.now() + lifetime })).toString('base64url');
  return `${payload}.${sign(name, payload)}`;
}

function read(req: Request, name: string): string | null {
  if (!google) return null;
  const cookie = req.headers.cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`));
  const [payload, signature] = cookie?.slice(name.length + 1).split('.') ?? [];
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(name, payload));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const { value, expires } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof value === 'string' && typeof expires === 'number' && expires > Date.now() ? value : null;
  } catch {
    return null;
  }
}

export const auth = Router();
auth.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

auth.get('/session', (req, res) => {
  res.json({ authenticated: Boolean(read(req, sessionCookie)), googleConfigured: Boolean(google) });
});

auth.get('/google', (req, res) => {
  if (!google) return res.redirect('/masuk?error=configuration');
  const state = randomBytes(32).toString('base64url');
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const ttl = 10 * 60 * 1000;
  res.cookie(oauthCookie, seal(oauthCookie, `${state}:${verifier}`, ttl), { ...oauthOptions, maxAge: ttl });
  const url = new URL(google.generateAuthUrl({ redirect_uri: callbackFor(req), scope: ['openid'], state, prompt: 'select_account' }));
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  res.redirect(url.toString());
});

auth.get('/google/callback', async (req, res) => {
  const [state, verifier] = read(req, oauthCookie)?.split(':') ?? [];
  res.clearCookie(oauthCookie, oauthOptions);
  const { code } = req.query;
  if (!google || !state || !verifier || req.query.state !== state || typeof code !== 'string') {
    return res.redirect('/masuk?error=google');
  }
  try {
    const { tokens } = await google.getToken({ code, codeVerifier: verifier, redirect_uri: callbackFor(req) });
    if (!tokens.id_token) return res.redirect('/masuk?error=google');
    const ticket = await google.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
    const subject = ticket.getPayload()?.sub;
    if (!subject) return res.redirect('/masuk?error=google');
    const ttl = 8 * 60 * 60 * 1000;
    res.cookie(sessionCookie, seal(sessionCookie, subject, ttl), { ...cookieOptions, maxAge: ttl });
    res.redirect('/');
  } catch {
    res.redirect('/masuk?error=google');
  }
});

auth.post('/logout', (req, res) => {
  if (req.get('Origin') !== requestOrigin(req)) return res.sendStatus(403);
  res.clearCookie(sessionCookie, cookieOptions);
  res.redirect(303, '/masuk');
});

export const requireSession: RequestHandler = (req, res, next) => {
  if (!read(req, sessionCookie)) {
    res.status(401).json({ error: 'Silakan masuk untuk melanjutkan.' });
    return;
  }
  next();
};
