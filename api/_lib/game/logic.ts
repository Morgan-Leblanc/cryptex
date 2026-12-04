// Logique de jeu pure (sans I/O) : testable unitairement.
import type { Difficulty, GameState, Player, RoundConfig } from './types.js';

export const ROUND_COUNT = 6;
export const MAX_HINTS = 3;
export const GAME_TTL_MS = 48 * 60 * 60 * 1000;

export const DEFAULT_ROUNDS: readonly RoundConfig[] = [
  {
    id: 1, name: "L'Éveil", solution: 'AURORE', difficulty: 'Facile',
    question: 'Le moment où le soleil se lève et peint le ciel de couleurs chaudes...',
    hints: ["C'est un moment de la journée", 'Ça commence par un A', '6 lettres, synonyme de lever du jour'],
  },
  {
    id: 2, name: 'Le Mystère', solution: 'ENIGME', difficulty: 'Moyen',
    question: "Une question sans réponse évidente, un puzzle pour l'esprit...",
    hints: ['Un casse-tête intellectuel', 'Ça commence par un E', 'Souvent posée par le Sphinx'],
  },
  {
    id: 3, name: 'La Quête', solution: 'TRESOR', difficulty: 'Moyen',
    question: 'Ce que les pirates cherchaient au bout de la carte...',
    hints: ['Souvent enterré', 'Ça commence par un T', "Coffre rempli d'or"],
  },
  {
    id: 4, name: 'Le Savoir', solution: 'ESPRIT', difficulty: 'Difficile',
    question: 'Le siège de la pensée, là où naissent les idées...',
    hints: ["Lié à l'intelligence", 'Ça commence par un E', "L'âme et le corps, et..."],
  },
  {
    id: 5, name: 'Le Pouvoir', solution: 'FORCES', difficulty: 'Difficile',
    question: 'Ce qui permet de déplacer des montagnes, au pluriel...',
    hints: ["C'est au pluriel", 'Ça commence par un F', "L'armée en a beaucoup"],
  },
  {
    id: 6, name: "L'Ultime", solution: 'VAINCU', difficulty: 'Expert',
    question: "L'état de celui qui a perdu la bataille finale...",
    hints: ['Le contraire de vainqueur', 'Ça commence par un V', 'Participe passé'],
  },
];

const DIFFICULTIES: readonly Difficulty[] = ['Facile', 'Moyen', 'Difficile', 'Expert'];

export function cloneDefaultRounds(): RoundConfig[] {
  return DEFAULT_ROUNDS.map((r) => ({ ...r, hints: [...r.hints] }));
}

export function emptyFlags(): boolean[] {
  return Array<boolean>(ROUND_COUNT).fill(false);
}

export function emptyNumbers(): number[] {
  return Array<number>(ROUND_COUNT).fill(0);
}

export function createDefaultGameState(now: Date = new Date()): GameState {
  return {
    id: `game_${now.getTime()}`,
    rounds: cloneDefaultRounds(),
    isStarted: false,
    startedAt: null,
    createdAt: now.toISOString(),
    gameMode: 'free',
    currentRound: 0,
    roundActive: false,
    roundWinners: [],
    revealedHints: emptyNumbers(),
    resetAt: null,
    accessCode: null,
    isActive: false,
    expiresAt: null,
    adminCreatedAt: null,
    adminSessionId: null,
    adminConnectedAt: null,
  };
}

export function createNewGame(code: string, adminSessionId: string | null, now: Date = new Date()): GameState {
  return {
    ...createDefaultGameState(now),
    accessCode: code.toUpperCase(),
    isActive: true,
    expiresAt: new Date(now.getTime() + GAME_TTL_MS).toISOString(),
    adminCreatedAt: now.toISOString(),
    adminSessionId,
    adminConnectedAt: now.toISOString(),
  };
}

export function createPlayer(username: string, avatar?: string, now: Date = new Date()): Player {
  return {
    username,
    joinedAt: now.toISOString(),
    currentRound: 0,
    roundsCompleted: emptyFlags(),
    roundTimes: emptyNumbers(),
    isFinished: false,
    finishedAt: null,
    roundStartTime: null,
    hasFoundCurrentRound: false,
    avatar,
  };
}

export function isExpired(state: Pick<GameState, 'expiresAt'>, now: Date = new Date()): boolean {
  return state.expiresAt !== null && now > new Date(state.expiresAt);
}

/** Une partie est joignable si elle a été créée par l'admin et n'a pas été terminée. */
export function isJoinable(state: Pick<GameState, 'accessCode' | 'isActive'>): boolean {
  return Boolean(state.accessCode) && state.isActive;
}

/** Convertit un identifiant de manche reçu (nombre ou chaîne) en entier, ou null. */
export function parseRoundId(value: unknown): number | null {
  const n = typeof value === 'string' ? Number.parseInt(value, 10) : value;
  return typeof n === 'number' && Number.isInteger(n) ? n : null;
}

export function isValidRoundId(roundId: number | null): roundId is number {
  return roundId !== null && roundId >= 1 && roundId <= ROUND_COUNT;
}

export function normalizeSolution(solution: string): string {
  return solution.toUpperCase().replace(/[^A-Z]/g, '');
}

export function countCompleted(player: Pick<Player, 'roundsCompleted'>): number {
  return player.roundsCompleted.filter(Boolean).length;
}

export function totalTime(player: Pick<Player, 'roundTimes'>): number {
  return player.roundTimes.reduce((sum, t) => sum + t, 0);
}

export function getPlayersForAPI(players: Player[], gameState: Pick<GameState, 'gameMode' | 'currentRound'>) {
  return players.map((p) => ({
    username: p.username,
    currentRound: gameState.gameMode === 'controlled' ? gameState.currentRound : p.currentRound + 1,
    isFinished: p.isFinished,
    roundsCompleted: countCompleted(p),
    hasFoundCurrentRound: p.hasFoundCurrentRound,
    avatar: p.avatar,
  }));
}

export function getLeaderboard(players: Player[]) {
  return [...players]
    .sort((a, b) => {
      if (a.isFinished !== b.isFinished) return a.isFinished ? -1 : 1;
      const diff = countCompleted(b) - countCompleted(a);
      if (diff !== 0) return diff;
      return totalTime(a) - totalTime(b);
    })
    .map((p, index) => ({
      rank: index + 1,
      username: p.username,
      roundsCompleted: countCompleted(p),
      isFinished: p.isFinished,
      totalTime: totalTime(p),
      hasFoundCurrentRound: p.hasFoundCurrentRound,
      avatar: p.avatar,
    }));
}

export function getRoundWinners(players: Player[], gameState: Pick<GameState, 'roundWinners' | 'currentRound'>) {
  const byName = new Map(players.map((p) => [p.username, p]));
  const roundIndex = gameState.currentRound - 1;
  return gameState.roundWinners
    .map((username) => ({ username, time: byName.get(username)?.roundTimes[roundIndex] ?? 0 }))
    .sort((a, b) => a.time - b.time);
}

/** Manches vues par les joueurs : sans solution, avec seulement les indices révélés. */
export function toPublicRounds(gameState: Pick<GameState, 'rounds' | 'revealedHints'>) {
  return gameState.rounds.map((r, index) => {
    const hintsCount = gameState.revealedHints[index] ?? 0;
    return {
      id: r.id,
      name: r.name,
      difficulty: r.difficulty,
      question: r.question,
      hints: r.hints.slice(0, hintsCount),
      totalHints: r.hints.length,
      revealedHints: hintsCount,
      solutionLength: r.solution.length || ROUND_COUNT,
    };
  });
}

export type RoundUpdateResult =
  | { ok: true; updates: Partial<Omit<RoundConfig, 'id'>> }
  | { ok: false; error: string };

/** Ne garde que les champs modifiables d'une manche et les valide. */
export function sanitizeRoundUpdates(input: unknown): RoundUpdateResult {
  if (!input || typeof input !== 'object') return { ok: false, error: 'updates must be an object' };
  const raw = input as Record<string, unknown>;
  const updates: Partial<Omit<RoundConfig, 'id'>> = {};

  if (typeof raw.name === 'string') updates.name = raw.name;
  if (typeof raw.question === 'string') updates.question = raw.question;
  if (typeof raw.difficulty === 'string') {
    if (!DIFFICULTIES.includes(raw.difficulty as Difficulty)) return { ok: false, error: 'Invalid difficulty' };
    updates.difficulty = raw.difficulty as Difficulty;
  }
  if (Array.isArray(raw.hints)) {
    updates.hints = raw.hints.filter((h): h is string => typeof h === 'string');
  }
  if (raw.solution !== undefined) {
    if (typeof raw.solution !== 'string') return { ok: false, error: 'Invalid solution' };
    const solution = normalizeSolution(raw.solution);
    if (solution.length === 0) return { ok: false, error: 'Solution must contain at least one letter' };
    updates.solution = solution;
  }
  return { ok: true, updates };
}
