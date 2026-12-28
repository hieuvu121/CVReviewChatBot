import { cvExtractResponseSchema, reviewResponseSchema } from '@cv-review/shared';
import type * as z from 'zod';

import { storedChatSchema } from '../features/chat/chat-entries';

/**
 * The session lives in `sessionStorage` (DECISIONS.md → State): it survives a refresh
 * and is gone when the tab closes. Every read is validated, because stored data can be
 * old or edited; every access is guarded, because storage can be blocked.
 */
const KEY_PREFIX = 'cv-review:';

export interface SessionItem<T> {
  /** The stored value, or undefined when missing, invalid or unreadable. */
  read(): T | undefined;
  /** False when the browser refused to store it (blocked or full). */
  write(value: T): boolean;
  remove(): void;
}

function storage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export function sessionItem<S extends z.ZodType>(
  name: string,
  schema: S,
): SessionItem<z.output<S>> {
  const key = KEY_PREFIX + name;
  return {
    read() {
      try {
        const raw = storage()?.getItem(key);
        if (raw === null || raw === undefined) return undefined;
        const parsed = schema.safeParse(JSON.parse(raw));
        if (parsed.success) return parsed.data;
      } catch {
        // Unreadable JSON or blocked storage: treated like invalid data below.
      }
      this.remove();
      return undefined;
    },
    write(value) {
      try {
        const target = storage();
        if (!target) return false;
        target.setItem(key, JSON.stringify(value));
        return true;
      } catch {
        // Only the key name: the value is the user's CV or chat.
        console.warn(`Could not save ${key} to sessionStorage`);
        return false;
      }
    },
    remove() {
      try {
        storage()?.removeItem(key);
      } catch {
        // Blocked storage holds nothing of ours to remove.
      }
    },
  };
}

/** "Start over" (F6): removes everything this app stored, and nothing else. */
export function clearSession(): void {
  try {
    const target = storage();
    if (!target) return;
    const ours = Object.keys(target).filter((key) => key.startsWith(KEY_PREFIX));
    ours.forEach((key) => target.removeItem(key));
  } catch {
    // Nothing stored when storage is blocked.
  }
}

/** The uploaded CV: text and file details from `POST /api/cv/extract`. */
export const cvSession = sessionItem('cv', cvExtractResponseSchema);

/** The review of that CV, generated once (F4 1: a refresh never calls the AI again). */
export const reviewSession = sessionItem('review', reviewResponseSchema);

/** The follow-up chat and the tokens it used (F3-chat.md → 6). */
export const chatSession = sessionItem('chat', storedChatSchema);
