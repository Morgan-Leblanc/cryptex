import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROUNDS,
  createDefaultGameState,
  createNewGame,
  createPlayer,
  getLeaderboard,
  getPlayersForAPI,
  getRoundWinners,
  isExpired,
  isJoinable,
  parseRoundId,
  sanitizeRoundUpdates,
  toPublicRounds,
} from '../../api/_lib/game/logic.js';
import { needsSsl } from '../../api/_lib/db/client.js';
import { generateAdminToken, getAdminFromHeader } from '../../api/_lib/auth.js';
import type { Player } from '../../api/_lib/game/types.js';

function player(username: string, completed: number, times: number[], isFinished = false): Player {
  const p = createPlayer(username);
  p.roundsCompleted = p.roundsCompleted.map((_, i) => i < completed);
  p.roundTimes = [...times, 0, 0, 0, 0, 0, 0].slice(0, 6);
  p.isFinished = isFinished;
  return p;
}

describe('logique de jeu', () => {
  it("l'état par défaut copie les manches (pas de mutation partagée)", () => {
    const state = createDefaultGameState();
    state.rounds[0].hints.push('x');
    expect(DEFAULT_ROUNDS[0].hints).toHaveLength(3);
    expect(state).toMatchObject({ isActive: false, accessCode: null, revealedHints: [0, 0, 0, 0, 0, 0] });
  });

  it('une nouvelle partie expire 48h plus tard avec un code en majuscules', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    const game = createNewGame('abcd12', 'sess', now);
    expect(game.accessCode).toBe('ABCD12');
    expect(game.expiresAt).toBe('2026-01-03T00:00:00.000Z');
    expect(isExpired(game, new Date('2026-01-02T23:59:59Z'))).toBe(false);
    expect(isExpired(game, new Date('2026-01-03T00:00:01Z'))).toBe(true);
    expect(isJoinable(game)).toBe(true);
    expect(isJoinable({ ...game, isActive: false })).toBe(false);
  });

  it('classe les joueurs : terminés, puis nombre de manches, puis temps total', () => {
    const board = getLeaderboard([
      player('lent', 2, [50, 50]),
      player('rapide', 2, [10, 10]),
      player('fini', 6, [100, 100, 100, 100, 100, 100], true),
      player('debutant', 0, []),
    ]);
    expect(board.map((e) => e.username)).toEqual(['fini', 'rapide', 'lent', 'debutant']);
    expect(board[1]).toMatchObject({ rank: 2, roundsCompleted: 2, totalTime: 20 });
  });

  it('expose la manche courante selon le mode', () => {
    const p = { ...createPlayer('a'), currentRound: 2 };
    expect(getPlayersForAPI([p], { gameMode: 'free', currentRound: 5 })[0].currentRound).toBe(3);
    expect(getPlayersForAPI([p], { gameMode: 'controlled', currentRound: 5 })[0].currentRound).toBe(5);
  });

  it('trie les gagnants de la manche par temps', () => {
    const winners = getRoundWinners([player('a', 1, [30]), player('b', 1, [12])], {
      roundWinners: ['a', 'b', 'parti'],
      currentRound: 1,
    });
    expect(winners).toEqual([
      { username: 'parti', time: 0 },
      { username: 'b', time: 12 },
      { username: 'a', time: 30 },
    ]);
  });

  it("ne révèle ni solution ni indices non dévoilés aux joueurs", () => {
    const state = createDefaultGameState();
    state.revealedHints[0] = 2;
    const rounds = toPublicRounds(state);
    expect(rounds[0]).not.toHaveProperty('solution');
    expect(rounds[0].hints).toHaveLength(2);
    expect(rounds[0]).toMatchObject({ totalHints: 3, revealedHints: 2, solutionLength: 6 });
    expect(rounds[1].hints).toEqual([]);
  });

  it('parse les identifiants de manche', () => {
    expect(parseRoundId(3)).toBe(3);
    expect(parseRoundId('4')).toBe(4);
    expect(parseRoundId('x')).toBeNull();
    expect(parseRoundId(1.5)).toBeNull();
    expect(parseRoundId(undefined)).toBeNull();
  });

  it('assainit les mises à jour de manche', () => {
    expect(sanitizeRoundUpdates({ solution: 'é-t é', id: 4, difficulty: 'Moyen' })).toEqual({
      ok: true,
      updates: { solution: 'T', difficulty: 'Moyen' },
    });
    expect(sanitizeRoundUpdates({ difficulty: 'Impossible' })).toEqual({ ok: false, error: 'Invalid difficulty' });
    expect(sanitizeRoundUpdates(null).ok).toBe(false);
  });
});

describe('infrastructure', () => {
  it('active SSL pour Neon uniquement', () => {
    expect(needsSsl('postgres://u:p@ep-x.eu-central-1.aws.neon.tech/db?sslmode=require')).toBe(true);
    expect(needsSsl('postgres://morganleblanc@localhost:5432/cryptex_dev')).toBe(false);
  });

  it('vérifie les tokens admin', () => {
    const token = generateAdminToken('admin2026');
    expect(getAdminFromHeader(`Bearer ${token}`)).toEqual({ username: 'admin2026', isAdmin: true });
    expect(getAdminFromHeader(token)).toBeNull();
    expect(getAdminFromHeader(undefined)).toBeNull();
    expect(getAdminFromHeader('Bearer abc')).toBeNull();
  });
});
