import { STORAGE } from './game/constants.js';

export interface HighScore {
  name: string;
  score: number;
  level: number;
}

export function loadHighScores(key: string = STORAGE.HIGH_SCORE_KEY): HighScore[] {
  try {
    const raw = globalThis.localStorage?.getItem(key);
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

export function qualifiesForHighScore(score: number, key: string = STORAGE.HIGH_SCORE_KEY): boolean {
  if (score <= 0) return false;
  const scores = loadHighScores(key);
  return scores.length < STORAGE.MAX_HIGH_SCORES || score > (scores[scores.length - 1]?.score ?? 0);
}

export function saveHighScore(name: string, score: number, level: number, key: string = STORAGE.HIGH_SCORE_KEY): HighScore[] {
  const scores = [...loadHighScores(key), { name: name.trim() || STORAGE.DEFAULT_NAME, score, level }]
    .sort((a, b) => b.score - a.score)
    .slice(0, STORAGE.MAX_HIGH_SCORES);
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(scores));
  } catch {
    // Storage unavailable (private mode etc.) — high scores just won't persist.
  }
  return scores;
}

export function bestScore(key: string = STORAGE.HIGH_SCORE_KEY): number {
  return loadHighScores(key)[0]?.score ?? 0;
}