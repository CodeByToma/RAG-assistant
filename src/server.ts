/**
 * Hono HTTP server: /api/chat, /api/health, static demo + widget.
 */
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import * as Sentry from '@sentry/node';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runChat } from './agent/run-chat.js';
import { getConfig, loadConfig } from './config.js';
import { loadIndex } from './rag/search.js';
import { RateLimiter } from './security/rate-limit.js';
import { MAX_BODY_BYTES, parseChatBody } from './security/validate.js';
import { extractClientIp, hashVisitorId } from './security/visitor.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
/** Relative to process cwd — required by @hono/node-server serveStatic. */
const publicRoot = './public';

export function createApp(options?: { limiter?: RateLimiter }) {
  const cfg = getConfig();
  const limiter =
    options?.limiter ??
    new RateLimiter(
      cfg.RATE_LIMIT_PER_MINUTE,
      cfg.RATE_LIMIT_PER_DAY,
      cfg.GLOBAL_DAILY_REQUEST_CAP,
    );

  const app = new Hono();

  app.use('*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    await next();
  });

  app.use(
    '/api/*',
    cors({
      origin: (origin) => {
        if (!origin) return cfg.allowedOrigins[0] ?? '*';
        return cfg.allowedOrigins.includes(origin) ? origin : null;
      },
      allowMethods: ['POST', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
      credentials: false,
      maxAge: 86400,
    }),
  );

  app.get('/api/health', (c) => c.json({ status: 'ok' }));

  app.post(
    '/api/chat',
    bodyLimit({
      maxSize: MAX_BODY_BYTES,
      onError: (c) =>
        c.json(
          {
            error: 'payload_too_large',
            message: 'Request body too large (max 8 KB). / Corps trop volumineux (max 8 Ko).',
          },
          413,
        ),
    }),
    async (c) => {
      let raw: unknown;
      try {
        raw = await c.req.json();
      } catch {
        return c.json({ error: 'invalid_json', message: 'Invalid JSON body.' }, 400);
      }

      const parsed = parseChatBody(raw);
      if (!parsed.ok) {
        return c.json({ error: 'validation_error', message: parsed.error }, 400);
      }

      let socketIp: string | undefined;
      try {
        socketIp = getConnInfo(c).remote.address;
      } catch {
        socketIp = undefined;
      }

      const ip = extractClientIp(c.req.raw.headers, socketIp, cfg.TRUST_PROXY);
      const secret = cfg.VISITOR_HASH_SECRET ?? 'dev-only-visitor-secret';
      const visitorId = hashVisitorId(ip, secret);

      const decision = limiter.check(visitorId);
      if (!decision.ok) {
        c.header('Retry-After', String(decision.retryAfterSec));
        return c.json(
          {
            error: 'rate_limited',
            reason: decision.reason,
            message:
              'Trop de requêtes. Réessayez plus tard. / Too many requests. Please try again later.',
            retryAfterSec: decision.retryAfterSec,
          },
          429,
        );
      }

      // Required for Sentry Conversations — set before any AI call.
      Sentry.setConversationId(parsed.data.conversationId);
      Sentry.setUser({ id: visitorId });

      try {
        const result = await runChat({
          message: parsed.data.message,
          history: parsed.data.history,
          conversationId: parsed.data.conversationId,
          visitorId,
          locale: parsed.data.locale,
        });

        return c.json({
          answer: result.answer,
          sources: result.sources,
          conversationId: result.conversationId,
          guardrail: result.guardrail,
        });
      } catch (err) {
        Sentry.captureException(err);
        // Dev: surface the real error in the server console (never in the client body).
        if (cfg.NODE_ENV !== 'production') {
          console.error('[/api/chat]', err);
        }
        return c.json(
          {
            error: 'chat_failed',
            message:
              'Une erreur est survenue. Réessayez ou écrivez à contact@codebytoma.fr. / Something went wrong. Try again or email contact@codebytoma.fr.',
          },
          502,
        );
      } finally {
        Sentry.setConversationId(null);
      }
    },
  );

  app.use('/index.html', async (c, next) => {
    c.header(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data:",
        "connect-src 'self'",
        "font-src 'self' https://fonts.gstatic.com data:",
        "frame-ancestors 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; '),
    );
    await next();
  });

  app.use(
    '/*',
    serveStatic({
      root: publicRoot,
      rewriteRequestPath: (path) => (path === '/' ? '/index.html' : path),
    }),
  );

  return app;
}

function main() {
  loadConfig();
  loadIndex();
  const cfg = getConfig();
  const app = createApp();
  console.log(`CodeByToma assistant listening on :${cfg.PORT} (rag_mode=${cfg.RAG_MODE})`);
  serve({ fetch: app.fetch, port: cfg.PORT });
}

function isDirectRun(): boolean {
  const arg = process.argv[1];
  if (!arg) return false;
  const normalized = arg.replace(/\\/g, '/');
  return normalized.endsWith('/server.ts') || normalized.endsWith('/server.js');
}

if (isDirectRun() && process.env.VITEST !== 'true') {
  main();
}

export { publicRoot, __dirname as serverDir };
