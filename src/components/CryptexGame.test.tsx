import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CryptexGame } from './CryptexGame';
import { useGameStore } from '../stores/gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

const publicState = {
  accessCode: 'ABC123',
  isActive: true,
  isStarted: true,
  gameMode: 'free',
  currentRound: 0,
  roundActive: false,
  revealedHints: [0, 0, 0, 0, 0, 0],
  rounds: [1, 2, 3, 4, 5, 6].map((id) => ({ id, name: `Manche ${id}`, difficulty: 'Facile', solutionLength: 3, question: 'Q ?' })),
};

beforeEach(() => {
  useGameStore.setState({
    ...initial,
    isAuthenticated: true,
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
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function mockGame(checkCorrect: boolean) {
  return mockFetch((url) => {
    if (url === '/api/game') return { body: publicState };
    if (url.includes('/player/')) return { body: { hasFoundCurrentRound: false } };
    if (url.includes('action=check')) return { body: { correct: checkCorrect, solution: checkCorrect ? 'BAA' : undefined } };
    if (url.includes('action=complete-round')) return { body: { success: true } };
    return undefined;
  });
}

describe('CryptexGame', () => {
  it('affiche un message clair (et non des roues rouges) quand le mot est faux', async () => {
    mockGame(false);
    const user = userEvent.setup();
    render(<CryptexGame />);
    await screen.findByRole('heading', { name: 'Manche 1' });
    expect(screen.getAllByRole('spinbutton')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: 'Valider' }));
    expect(await screen.findByText(/« AAA » n'ouvre pas le cryptex/)).toBeInTheDocument();
    // Retour d'échec global : aucune roue n'est marquée individuellement fausse
    screen.getAllByRole('spinbutton').forEach((wheel) => expect(wheel.style.borderColor).not.toBe('rgb(239, 68, 68)'));

    // Toucher une roue efface le message
    await user.click(screen.getAllByRole('button', { name: /lettre suivante/ })[0]);
    expect(screen.queryByText(/n'ouvre pas le cryptex/)).not.toBeInTheDocument();
  });

  it('valide au clavier et conserve le temps de la manche pour le bilan', async () => {
    mockGame(true);
    const user = userEvent.setup();
    render(<CryptexGame />);
    await screen.findByRole('heading', { name: 'Manche 1' });

    const [first] = screen.getAllByRole('spinbutton');
    first.focus();
    await user.keyboard('b');
    await act(async () => {
      await new Promise((r) => setTimeout(r, 1100));
    });
    await user.keyboard('{Enter}');

    expect(await screen.findByText('Épreuve réussie !')).toBeInTheDocument();
    await vi.waitFor(() => expect(useGameStore.getState().session?.roundsCompleted[0]).toBe(true), { timeout: 3000 });
    expect(useGameStore.getState().session?.roundScores[0]).toBeGreaterThanOrEqual(1);
  });

  it('demande confirmation avant de quitter la partie', async () => {
    mockGame(false);
    const user = userEvent.setup();
    render(<CryptexGame />);
    await screen.findByRole('heading', { name: 'Manche 1' });

    await user.click(screen.getByRole('button', { name: 'Quitter la partie' }));
    expect(screen.getByRole('alertdialog', { name: 'Quitter la partie ?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continuer à jouer' }));
    expect(useGameStore.getState().user?.username).toBe('alice');
  });

  it('prévient le joueur quand la synchronisation échoue', async () => {
    mockFetch(() => ({ status: 500, body: {} }));
    render(<CryptexGame />);
    expect(await screen.findByText(/Connexion au gardien perdue/, {}, { timeout: 5000 })).toBeInTheDocument();
  });
});
