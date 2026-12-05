import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { useGameStore } from './stores/gameStore';
import { mockFetch } from './test/fetch';

const initial = useGameStore.getState();

beforeEach(() => {
  useGameStore.setState({
    ...initial,
    isAuthenticated: true,
    isAdmin: false,
    isWaitingForStart: false,
    accessCode: 'ABC123',
    user: { id: 'u', username: 'alice', createdAt: '', currentRound: 0, completedRounds: [], totalScore: 0 },
    session: {
      userId: 'u',
      username: 'alice',
      currentRound: 0,
      roundsCompleted: [false, false, false, false, false, false],
      roundScores: [0, 0, 0, 0, 0, 0],
      startedAt: '',
      isComplete: false,
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App (joueur en cours de partie)', () => {
  it("affiche « partie terminée » quand l'admin termine la partie, puis revient à l'accueil", async () => {
    mockFetch((url) => {
      // L'admin a terminé la partie : plus de code d'accès côté serveur
      if (url === '/api/game') return { body: { isStarted: false, isActive: false, accessCode: null, rounds: [] } };
      return undefined;
    });
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText(/partie terminée/i, {}, { timeout: 3000 })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /retour à l'accueil/i }));
    await vi.waitFor(() => expect(useGameStore.getState().isAuthenticated).toBe(false));
    expect(useGameStore.getState().accessCode).toBeNull();
  });
});
