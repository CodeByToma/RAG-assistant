/**
 * Strict request validation for POST /api/chat.
 */
import { z } from 'zod';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const noControlChars = (s: string) => {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 8 || c === 11 || c === 12 || (c >= 14 && c <= 31)) return false;
  }
  return true;
};

export const HistoryItemSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z
      .string()
      .min(1)
      .max(1000)
      .refine(noControlChars, { message: 'control characters not allowed' }),
  })
  .strict();

export const ChatRequestSchema = z
  .object({
    message: z
      .string()
      .min(1)
      .max(500)
      .refine(noControlChars, { message: 'control characters not allowed' }),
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
