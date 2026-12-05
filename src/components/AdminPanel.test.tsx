import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminPanel } from './AdminPanel';
import { useGameStore } from '../stores/gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

const activeGame = {
  id: 'game_1',
  rounds: [],
  isStarted: true,
  startedAt: null,
  createdAt: '',
  connectedPlayers: ['alice'],
  leaderboard: [],
  gameMode: 'free',
  currentRound: 0,
  roundActive: false,
  isActive: true,
  accessCode: 'ABC123',
};

beforeEach(() => {
  useGameStore.setState({
    ...initial,
    isAuthenticated: true,
    isAdmin: true,
    adminToken: 'token',
    accessCode: 'ABC123',
    user: { id: 'admin', username: 'admin2026', createdAt: '', currentRound: 0, completedRounds: [], totalScore: 0 },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AdminPanel', () => {
  it("revient à l'écran de création après « Terminer »", async () => {
    let game: typeof activeGame = activeGame;
    mockFetch((url, init) => {
      if (url.includes('action=end-game') && init?.method === 'POST') {
        game = { ...activeGame, isStarted: false, isActive: false, accessCode: null as unknown as string };
        return { body: { success: true } };
      }
      if (url.includes('admin=true')) return { body: game };
      return undefined;
    });
    const user = userEvent.setup();
    render(<AdminPanel />);

    await user.click(await screen.findByRole('button', { name: 'Terminer' }));
    await user.click(screen.getByRole('button', { name: /confirmer/i }));

    // Sans attendre le polling (3 s) : l'écran de création s'affiche tout de suite
    expect(await screen.findByText(/créer une partie/i, {}, { timeout: 1000 })).toBeInTheDocument();
  });
});
