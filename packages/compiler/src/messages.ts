import type { Document } from './types.js';

export type Command =
  | { op: 'compile'; source: string; messageId: string }
  | { op: 'reset'; messageId: string }
  | { op: 'append' | 'finish'; chunk: string };

export type Request = Command & { id: number };
export type Reply = { id: number; document?: Document } | { id: number; error: string };
