/**
 * Sentry must load before the app (node --import ./dist/instrument.js dist/server.js).
 * Agent Tracing: vercelAIIntegration is on by default when tracing is enabled.
 * Hono is auto-instrumented by @sentry/node >= 11.2 (honoIntegration).
 */
import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN?.trim();

Sentry.init({
  dsn: dsn || undefined,
  enabled: Boolean(dsn),
  environment: process.env.SENTRY_ENVIRONMENT ?? 'development',
  release: process.env.SENTRY_RELEASE || undefined,
  // Logs are on by default in recent SDKs; keep explicit for clarity.
  enableLogs: true,
  // Prefer dataCollection over deprecated sendDefaultPii (SDK v11).
  // GenAI I/O on for the contest (public knowledge + privacy notice).
  dataCollection: {
    genAI: { inputs: true, outputs: true },
  },
  tracesSampler: ({ name, attributes, inheritOrSampleWith }) => {
    const attrs = attributes as Record<string, unknown> | undefined;
    if (attrs?.['gen_ai.operation.name']) return 1.0;
    if (name?.includes('/api/chat') || name?.startsWith('bench')) return 1.0;
    if (name?.includes('/api/health')) return 0;
    return inheritOrSampleWith(0.1);
  },
});
