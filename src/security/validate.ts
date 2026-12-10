/**
 * Strict request validation for POST /api/chat.
 */
import { z } from 'zod';
import { normalizeUserText } from './sanitize.js';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const noControlChars = (s: string) => {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 8 || c === 11 || c === 12 || (c >= 14 && c <= 31)) return false;
  }
  return true;
};

const SafeText = (max: number) =>
  z
    .string()
    .min(1)
    .max(max)
    .transform((s) => normalizeUserText(s))
    .refine((s) => s.length >= 1, { message: 'empty after normalization' })
    .refine((s) => s.length <= max, { message: `max ${max} characters` })
    .refine(noControlChars, { message: 'control characters not allowed' });

export const HistoryItemSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: SafeText(1000),
  })
  .strict();

export const ChatRequestSchema = z
  .object({
    message: SafeText(500),
    history: z.array(HistoryItemSchema).max(8).default([]),
    conversationId: z.string().regex(UUID_V4, 'conversationId must be a UUID v4'),
    locale: z.enum(['fr', 'en']).optional(),
  })
  .strict();

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const MAX_BODY_BYTES = 8 * 1024;

export function parseChatBody(raw: unknown):
  | { ok: true; data: ChatRequest }
  | { ok: false; error: string } {
  const parsed = ChatRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, data: parsed.data };
}

export function isJsonContentType(header: string | undefined): boolean {
  if (!header) return false;
  const base = header.split(';')[0]?.trim().toLowerCase() ?? '';
  return base === 'application/json';
}
