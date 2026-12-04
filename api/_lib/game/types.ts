export type Difficulty = 'Facile' | 'Moyen' | 'Difficile' | 'Expert';
export type GameMode = 'free' | 'controlled';

export interface RoundConfig {
  id: number;
  name: string;
  solution: string;
  difficulty: Difficulty;
  question: string;
  hints: string[];
}

export interface Player {
  username: string;
  joinedAt: string;
  /** Index 0-based de la manche en cours (mode libre). */
  currentRound: number;
  roundsCompleted: boolean[];
  roundTimes: number[];
  isFinished: boolean;
  finishedAt: string | null;
  /** Timestamp (ms) du début de la manche en cours pour ce joueur. */
  roundStartTime: number | null;
  hasFoundCurrentRound: boolean;
  avatar?: string;
}

export interface GameState {
  id: string;
  rounds: RoundConfig[];
  isStarted: boolean;
  startedAt: string | null;
  createdAt: string;
  gameMode: GameMode;
  /** Mode contrôlé : 0 = aucune manche lancée, 1-6 = manche en cours. */
  currentRound: number;
  roundActive: boolean;
  roundWinners: string[];
  revealedHints: number[];
  resetAt: string | null;
  accessCode: string | null;
  isActive: boolean;
  expiresAt: string | null;
  adminCreatedAt: string | null;
  adminSessionId: string | null;
  adminConnectedAt: string | null;
}
