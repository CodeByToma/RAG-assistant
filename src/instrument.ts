/**
 * Sentry must load before the app (node --import ./dist/instrument.js dist/server.js).
 * Agent Tracing: vercelAIIntegration is on by default when tracing is enabled.
 */
import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN?.trim();

Sentry.init({
  dsn: dsn || undefined,
  enabled: Boolean(dsn),
  environment: process.env.SENTRY_ENVIRONMENT ?? 'development',
  // Sentry Node SDK v11: prefer dataCollection over deprecated sendDefaultPii.
  // Keep PII off; genAI I/O enabled for the contest (public knowledge + privacy notice).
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
