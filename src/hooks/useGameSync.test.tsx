import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useGameSync, SYNC_INTERVAL_MS } from './useGameSync';
import { useGameStore } from '../stores/gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

function waitingPlayer() {
  useGameStore.setState({
    isAuthenticated: true,
    isAdmin: false,
    isWaitingForStart: true,
    accessCode: 'ABC123',
    user: { id: 'u', username: 'alice', createdAt: '', currentRound: 0, completedRounds: [], totalScore: 0 },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  useGameStore.setState(initial, true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useGameSync (polling de la salle d’attente)', () => {
  it('quitte la salle d’attente quand l’admin lance la partie', async () => {
    let started = false;
    mockFetch(() => ({ body: { isStarted: started, accessCode: 'ABC123', resetAt: null } }));
    waitingPlayer();
    renderHook(() => useGameSync());

    await act(async () => {
      await vi.advanceTimersByTimeAsync(SYNC_INTERVAL_MS);
    });
    expect(useGameStore.getState().isWaitingForStart).toBe(true);

    started = true;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SYNC_INTERVAL_MS);
    });
    expect(useGameStore.getState().isWaitingForStart).toBe(false);
  });

  it('affiche « partie terminée » quand la partie est réinitialisée ou terminée', async () => {
    let resetAt = '2026-01-01T00:00:00.000Z';
    mockFetch(() => ({ body: { isStarted: false, accessCode: 'ABC123', resetAt } }));
    waitingPlayer();
    renderHook(() => useGameSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SYNC_INTERVAL_MS);
    });
    expect(useGameStore.getState().isAuthenticated).toBe(true);

    expect(useGameStore.getState().gameEnded).toBe(false);

    resetAt = '2026-01-01T01:00:00.000Z';
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SYNC_INTERVAL_MS);
    });
    expect(useGameStore.getState().gameEnded).toBe(true);
  });

  it('ne fait rien pour un admin', async () => {
    const fetchMock = mockFetch(() => ({ body: {} }));
    useGameStore.setState({ isAuthenticated: true, isAdmin: true, isWaitingForStart: true });
    renderHook(() => useGameSync());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(SYNC_INTERVAL_MS * 2);
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
