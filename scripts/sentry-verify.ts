/**
 * One-shot verification: send a known error to Sentry, then exit.
 * Usage: npx tsx --env-file=.env --import ./src/instrument.ts scripts/sentry-verify.ts
 */
import * as Sentry from '@sentry/node';

const marker = 'Sentry verification error from rag-assistant setup';

async function main() {
  if (!process.env.SENTRY_DSN?.trim()) {
    console.error('SENTRY_DSN is empty — cannot verify.');
    process.exit(1);
  }

  Sentry.logger.info('sentry-verify starting', { marker });

  try {
    throw new Error(marker);
  } catch (err) {
    Sentry.captureException(err);
  }

  const flushed = await Sentry.flush(10_000);
  console.log(flushed ? 'Event flushed to Sentry.' : 'Flush timed out.');
  process.exit(flushed ? 0 : 1);
}

void main();
