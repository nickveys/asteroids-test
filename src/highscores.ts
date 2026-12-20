import { STORAGE } from './game/constants.js';

export interface HighScore {
  name: string;
  score: number;
  level: number;
}

export function loadHighScores(): HighScore[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE.HIGH_SCORE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is HighScore =>
        typeof entry === 'object' && entry !== null &&
        typeof (entry as HighScore).name === 'string' &&
        typeof (entry as HighScore).score === 'number' &&
        typeof (entry as HighScore).level === 'number',
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, STORAGE.MAX_HIGH_SCORES);
  } catch {
    return [];
  }
}

export function qualifiesForHighScore(score: number): boolean {
  if (score <= 0) return false;
  const scores = loadHighScores();
  return scores.length < STORAGE.MAX_HIGH_SCORES || score > (scores[scores.length - 1]?.score ?? 0);
}

export function saveHighScore(name: string, score: number, level: number): HighScore[] {
  const scores = [...loadHighScores(), { name: name.trim() || STORAGE.DEFAULT_NAME, score, level }]
    .sort((a, b) => b.score - a.score)
    .slice(0, STORAGE.MAX_HIGH_SCORES);
  try {
    globalThis.localStorage?.setItem(STORAGE.HIGH_SCORE_KEY, JSON.stringify(scores));
  } catch {
    // Storage unavailable (private mode etc.) — high scores just won't persist.
  }
  return scores;
}

export function bestScore(): number {
  return loadHighScores()[0]?.score ?? 0;
}