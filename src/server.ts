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
import { InFlightGuard } from './security/concurrency.js';
import { DEMO_CSP, securityHeaders } from './security/headers.js';
import { RateLimiter } from './security/rate-limit.js';
import { isJsonContentType, MAX_BODY_BYTES, parseChatBody } from './security/validate.js';
import { extractClientIp, hashVisitorId } from './security/visitor.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
/** Relative to process cwd — required by @hono/node-server serveStatic. */
const publicRoot = './public';

export function createApp(options?: { limiter?: RateLimiter; inFlight?: InFlightGuard }) {
  const cfg = getConfig();
  const limiter =
    options?.limiter ??
    new RateLimiter(
      cfg.RATE_LIMIT_PER_MINUTE,
      cfg.RATE_LIMIT_PER_DAY,
      cfg.GLOBAL_DAILY_REQUEST_CAP,
    );
  const inFlight = options?.inFlight ?? new InFlightGuard(1);

  const app = new Hono();

  app.use('*', securityHeaders);

  app.use(
    '/api/*',
    cors({
      origin: (origin) => {
        // Browsers send Origin on cross-origin (and usually same-origin POST).
        // Never reflect a default allowlist entry when Origin is absent.
        if (!origin) return null;
        return cfg.allowedOrigins.includes(origin) ? origin : null;
      },
      allowMethods: ['POST', 'OPTIONS', 'GET'],
      allowHeaders: ['Content-Type'],
      credentials: false,
      maxAge: 600,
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
      if (!isJsonContentType(c.req.header('content-type'))) {
        return c.json(
          { error: 'unsupported_media_type', message: 'Content-Type must be application/json.' },
          415,
        );
      }

      // Production: require an allowlisted Origin (blocks casual cross-site form abuse).
      const origin = c.req.header('origin');
      if (cfg.NODE_ENV === 'production') {
        if (!origin || !cfg.allowedOrigins.includes(origin)) {
          return c.json({ error: 'forbidden_origin', message: 'Origin not allowed.' }, 403);
        }
      }

      let raw: unknown;
      try {
        raw = await c.req.json();
      } catch {
        return c.json({ error: 'invalid_json', message: 'Invalid JSON body.' }, 400);
      }

      const parsed = parseChatBody(raw);
      if (!parsed.ok) {
        const message =
          cfg.NODE_ENV === 'production' ? 'Invalid request.' : parsed.error;
        return c.json({ error: 'validation_error', message }, 400);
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

      if (!inFlight.tryAcquire(visitorId)) {
        c.header('Retry-After', '2');
        return c.json(
          {
            error: 'too_many_inflight',
            message:
              'Une requête est déjà en cours. / A request is already in progress.',
            retryAfterSec: 2,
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

        c.header('Cache-Control', 'no-store');
        return c.json({
          answer: result.answer,
          sources: result.sources,
          conversationId: result.conversationId,
          guardrail: result.guardrail,
        });
      } catch (err) {
        Sentry.captureException(err);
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
        inFlight.release(visitorId);
        Sentry.setConversationId(null);
      }
    },
  );

  // Explicit 405 for wrong methods on chat
  app.all('/api/chat', (c) =>
    c.json({ error: 'method_not_allowed', message: 'Use POST.' }, 405),
  );

  const withDemoCsp = async (
    c: Parameters<typeof securityHeaders>[0],
    next: () => Promise<void>,
  ) => {
    c.header('Content-Security-Policy', DEMO_CSP);
    await next();
  };

  app.use('/', withDemoCsp);
  app.use('/index.html', withDemoCsp);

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
