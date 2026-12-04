import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGameStore } from './gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

beforeEach(() => {
  localStorage.clear();
  useGameStore.setState(initial, true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('gameStore', () => {
  it('valide un code de partie et mémorise le code', async () => {
    mockFetch((url) => (url.includes('validate-code') ? { body: { success: true, gameId: 'game_1' } } : undefined));
    const result = await useGameStore.getState().validateCode('abc123');
    expect(result).toEqual({ success: true });
    expect(useGameStore.getState()).toMatchObject({ isAuthenticated: true, accessCode: 'ABC123', gameId: 'game_1' });
  });

  it("remonte le message d'erreur du serveur", async () => {
    mockFetch(() => ({ status: 401, body: { error: 'Invalid code', message: 'Code invalide' } }));
    const result = await useGameStore.getState().validateCode('zzzzzz');
    expect(result).toEqual({ error: 'Invalid code', message: 'Code invalide' });
    expect(useGameStore.getState().isAuthenticated).toBe(false);
  });

  it('rejoint la partie et crée une session en attente', async () => {
    mockFetch(() => ({ body: { success: true, game: { id: 'g', accessCode: 'ABC123', isStarted: false } } }));
    await useGameStore.getState().login('Alice', 'gif');
    const state = useGameStore.getState();
    expect(state.user).toMatchObject({ username: 'Alice', avatar: 'gif' });
    expect(state.session?.roundsCompleted).toEqual([false, false, false, false, false, false]);
    expect(state.isWaitingForStart).toBe(true);
    expect(state.accessCode).toBe('ABC123');
  });

  it("envoie le token admin pour les actions d'administration", async () => {
    const fetchMock = mockFetch((url) => {
      if (url.includes('admin-auth')) return { body: { success: true, token: 'jwt-123' } };
      if (url.includes('create-game')) return { body: { success: true, game: { id: 'g', accessCode: 'ABC123' } } };
      return undefined;
    });
    await useGameStore.getState().adminLogin('admin2026');
    expect(useGameStore.getState()).toMatchObject({ isAdmin: true, adminToken: 'jwt-123' });

    await useGameStore.getState().createGame('ABC123');
    const [, init] = fetchMock.mock.calls.find(([url]) => String(url).includes('create-game'))!;
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer jwt-123');
  });

  it('complète les manches puis passe en victoire', () => {
    useGameStore.setState({
      user: { id: 'u', username: 'a', createdAt: '', currentRound: 0, completedRounds: [], totalScore: 0 },
      session: {
        userId: 'u', username: 'a', currentRound: 0, startedAt: '', isComplete: false,
        roundsCompleted: [true, true, true, true, true, false], roundScores: [0, 0, 0, 0, 0, 0],
      },
    });
    useGameStore.getState().completeRound(5, 10);
    expect(useGameStore.getState().session?.isComplete).toBe(true);
    expect(useGameStore.getState().user?.totalScore).toBe(10);
  });

  it('forceLogout efface toute la session locale', () => {
    useGameStore.setState({ isAuthenticated: true, accessCode: 'X', adminToken: 't', isAdmin: true });
    useGameStore.getState().forceLogout();
    expect(useGameStore.getState()).toMatchObject({ isAuthenticated: false, accessCode: null, adminToken: null, isAdmin: false });
  });
});
