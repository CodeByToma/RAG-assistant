/**
 * Core chat agent — used by HTTP route and benchmark scripts.
 */
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { generateText, isStepCount, type LanguageModel } from 'ai';
import * as Sentry from '@sentry/node';
import { getConfig } from '../config.js';
import {
  checkGuardrails,
  FALLBACK_ANSWER,
  looksLikeOfferQuestion,
  regenerationReminder,
  type GuardrailStatus,
} from './guardrails.js';
import { getSystemPrompt, type RagMode } from './prompts.js';
import { createAgentTools } from './tools.js';
import { INJECTION_REMINDER, looksLikePromptInjection } from '../security/injection.js';
import { sanitizeAssistantText, sanitizeSources } from '../security/sanitize.js';

export type ChatMessage = { role: 'user' | 'assistant'; content: string };

export type RunChatInput = {
  message: string;
  history: ChatMessage[];
  conversationId: string;
  visitorId: string;
  mode?: RagMode;
  locale?: 'fr' | 'en';
  /** Dependency injection for tests — skips real LLM. */
  model?: LanguageModel;
};

export type RunChatResult = {
  answer: string;
  sources: Array<{ title: string; url: string }>;
  conversationId: string;
  guardrail: GuardrailStatus;
  usage?: { inputTokens: number; outputTokens: number; totalTokens: number };
  steps: number;
  toolErrors: number;
  offerToolCalled: boolean;
};

const GLOBAL_TIMEOUT_MS = 25_000;

function collectAllowedAmounts(toolResults: unknown[]): number[] {
  const allowed = new Set<number>([49]);
  for (const r of toolResults) {
    const price = (r as { price?: { monthlyEur?: number } })?.price;
    if (typeof price?.monthlyEur === 'number') allowed.add(price.monthlyEur);
  }
  return [...allowed];
}

function extractSources(steps: Array<{ toolResults?: unknown[] }>): Array<{ title: string; url: string }> {
  const out: Array<{ title: string; url: string }> = [];
  const seen = new Set<string>();
  for (const step of steps) {
    for (const tr of step.toolResults ?? []) {
      const output = (tr as { output?: unknown }).output ?? tr;
      const results = (output as { results?: Array<{ title?: string; url?: string }> })?.results;
      if (!Array.isArray(results)) continue;
      for (const hit of results) {
        if (!hit?.title || !hit?.url) continue;
        const key = `${hit.title}|${hit.url}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ title: hit.title, url: hit.url });
      }
    }
  }
  return out;
}

function countToolErrors(steps: Array<{ toolResults?: unknown[]; toolCalls?: unknown[] }>): number {
  let n = 0;
  for (const step of steps) {
    for (const tr of step.toolResults ?? []) {
      const t = tr as { output?: unknown; type?: string; error?: unknown };
      if (t.error || t.type === 'tool-error') n += 1;
      const out = t.output as { error?: string } | undefined;
      // Structured unknown_offer is not an exception — do not count as tool error.
      if (out && typeof out === 'object' && 'error' in out && out.error !== 'unknown_offer') {
        // ignore
      }
    }
  }
  return n;
}

function offerToolWasCalled(steps: Array<{ toolCalls?: Array<{ toolName?: string }> }>): boolean {
  return steps.some((s) => (s.toolCalls ?? []).some((c) => c.toolName === 'get_offer_details'));
}

function collectToolOutputs(steps: Array<{ toolResults?: unknown[] }>): unknown[] {
  const outs: unknown[] = [];
  for (const step of steps) {
    for (const tr of step.toolResults ?? []) {
      const output = (tr as { output?: unknown }).output ?? tr;
      outs.push(output);
    }
  }
  return outs;
}

export async function runChat(input: RunChatInput): Promise<RunChatResult> {
  const cfg = getConfig();
  const mode: RagMode = input.mode ?? cfg.RAG_MODE;
  const optimized = mode === 'optimized';

  Sentry.setTag('rag_mode', mode);
  Sentry.setTag('llm_model', cfg.LLM_MODEL);
  if (input.locale) Sentry.setTag('locale', input.locale);

  const injectionSuspected = looksLikePromptInjection(input.message);
  Sentry.setTag('prompt_injection_suspected', injectionSuspected ? 'yes' : 'no');

  const provider = createOpenAICompatible({
    name: 'llm',
    baseURL: cfg.LLM_BASE_URL,
    apiKey: cfg.LLM_API_KEY ?? 'missing-key',
    includeUsage: true,
  });

  const model = input.model ?? provider.chatModel(cfg.LLM_MODEL);
  const tools = createAgentTools(mode);

  const historyLimit = optimized ? 6 : input.history.length;
  const history = input.history.slice(-historyLimit);

  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = [
    ...history,
    { role: 'user', content: input.message },
  ];

  const runOnce = async (extraSystem?: string) => {
    const extras = [injectionSuspected ? INJECTION_REMINDER : '', extraSystem ?? '']
      .filter(Boolean)
      .join('\n\n');
    const system = extras
      ? `${getSystemPrompt(mode)}\n\n${extras}`
      : getSystemPrompt(mode);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), GLOBAL_TIMEOUT_MS);
    try {
      return await generateText({
        model,
        system,
        messages,
        tools,
        stopWhen: isStepCount(optimized ? 4 : 12),
        temperature: 0.2,
        maxOutputTokens: optimized ? 220 : undefined,
        abortSignal: controller.signal,
        // AI SDK v7 TelemetryOptions: functionId + record flags (no metadata field).
        // Conversation/user context is set via Sentry.setConversationId / setUser / setTag.
        telemetry: {
          isEnabled: true,
          functionId: 'codebytoma-assistant',
          recordInputs: true,
          recordOutputs: true,
        },
      });
    } finally {
      clearTimeout(timer);
    }
  };

  let result;
  try {
    result = await runOnce();
  } catch (err) {
    Sentry.captureException(err);
    throw err;
  }

  let steps = result.steps ?? [];
  let answer = result.text?.trim() ?? '';
  let offerCalled = offerToolWasCalled(steps);
  const allowed = collectAllowedAmounts(collectToolOutputs(steps));
  let guard = checkGuardrails(answer, {
    allowedAmounts: allowed,
    offerToolCalled: offerCalled,
    discussesOffers: looksLikeOfferQuestion(input.message),
  });

  let guardrail: GuardrailStatus = 'ok';

  if (!guard.ok) {
    try {
      result = await runOnce(regenerationReminder());
      steps = result.steps ?? [];
      answer = result.text?.trim() ?? '';
      offerCalled = offerToolWasCalled(steps);
      guard = checkGuardrails(answer, {
        allowedAmounts: collectAllowedAmounts(collectToolOutputs(steps)),
        offerToolCalled: offerCalled,
        discussesOffers: looksLikeOfferQuestion(input.message),
      });
      guardrail = guard.ok ? 'regenerated' : 'blocked';
      if (!guard.ok) answer = FALLBACK_ANSWER;
    } catch (err) {
      Sentry.captureException(err);
      guardrail = 'blocked';
      answer = FALLBACK_ANSWER;
    }
  }

  Sentry.setTag('guardrail', guardrail);

  const usage = result.totalUsage
    ? {
        inputTokens: result.totalUsage.inputTokens ?? 0,
        outputTokens: result.totalUsage.outputTokens ?? 0,
        totalTokens:
          (result.totalUsage.inputTokens ?? 0) + (result.totalUsage.outputTokens ?? 0),
      }
    : undefined;

  return {
    answer: sanitizeAssistantText(answer),
    sources: sanitizeSources(extractSources(steps)),
    conversationId: input.conversationId,
    guardrail,
    usage,
    steps: steps.length,
    toolErrors: countToolErrors(steps),
    offerToolCalled: offerCalled,
  };
}
