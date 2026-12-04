import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { WaitingRoom } from './WaitingRoom';
import { useGameStore } from '../stores/gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

beforeEach(() => {
  useGameStore.setState({
    ...initial,
    isAuthenticated: true,
    isWaitingForStart: true,
    user: { id: 'u', username: 'alice', createdAt: '', currentRound: 0, completedRounds: [], totalScore: 0 },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WaitingRoom', () => {
  it("affiche les joueurs connectés via l'état public (sans accès admin)", async () => {
    const fetchMock = mockFetch((url) =>
      url === '/api/game'
        ? { body: { isStarted: false, players: [{ username: 'alice' }, { username: 'bob' }] } }
        : undefined,
    );
    render(<WaitingRoom />);
    expect(await screen.findByText('bob')).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([url]) => !String(url).includes('admin=true'))).toBe(true);
  });

  it('passe en jeu quand la partie démarre', async () => {
    mockFetch(() => ({ body: { isStarted: true, players: [] } }));
    render(<WaitingRoom />);
    await vi.waitFor(() => expect(useGameStore.getState().isWaitingForStart).toBe(false));
  });
});
