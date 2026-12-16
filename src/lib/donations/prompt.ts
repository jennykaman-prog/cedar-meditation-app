/**
 * Donation invitation policy (pure, unit-tested).
 * - Only ever offered AFTER a completed passage (never interrupts a session).
 * - Never depends on feelings/mood or any sensitive signal.
 * - Frequency capped and respects dismissal cooldown.
 */
export interface PromptConfig {
  enabled: boolean;
  minCompletionsBeforeFirst: number;
  minDaysBetween: number;
  maxPerMonth: number;
  dismissCooldownDays: number;
}

export interface PromptState {
  completions: number;
  shown: string[]; // ISO timestamps of prompts shown
  dismissedAt: string | null;
}

export const EMPTY_PROMPT_STATE: PromptState = { completions: 0, shown: [], dismissedAt: null };
const DAY = 86400_000;

export function shouldShowPrompt(cfg: PromptConfig, state: PromptState, now = new Date()): boolean {
  if (!cfg.enabled) return false;
  if (state.completions < cfg.minCompletionsBeforeFirst) return false;
  const t = now.getTime();
  if (state.dismissedAt && t - Date.parse(state.dismissedAt) < cfg.dismissCooldownDays * DAY) return false;
  const shown = state.shown.map((s) => Date.parse(s)).filter((n) => !Number.isNaN(n));
  const last = shown.length ? Math.max(...shown) : null;
  if (last !== null && t - last < cfg.minDaysBetween * DAY) return false;
  const inLast30 = shown.filter((s) => t - s < 30 * DAY).length;
  return inLast30 < cfg.maxPerMonth;
}

export const recordCompletion = (s: PromptState): PromptState => ({ ...s, completions: s.completions + 1 });
export const recordShown = (s: PromptState, now = new Date()): PromptState => ({ ...s, shown: [...s.shown.slice(-20), now.toISOString()] });
export const recordDismissed = (s: PromptState, now = new Date()): PromptState => ({ ...s, dismissedAt: now.toISOString() });
