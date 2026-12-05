import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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

    await user.click(await screen.findByRole('button', { name: 'Terminer la partie' }));
    // Confirmation explicite dans une boîte de dialogue
    const dialog = await screen.findByRole('alertdialog', { name: /terminer la partie/i });
    await user.click(within(dialog).getByRole('button', { name: /terminer définitivement/i }));

    // Sans attendre le polling (3 s) : l'écran de création s'affiche tout de suite
    expect(await screen.findByText(/créer une partie/i, {}, { timeout: 1000 })).toBeInTheDocument();
  });
});

describe('AdminPanel : retours et confirmations', () => {
  it("affiche l'erreur du serveur quand une action échoue", async () => {
    mockFetch((url, init) => {
      if (url.includes('action=start') && init?.method === 'POST') {
        return { status: 400, body: { error: 'Game already started', message: 'La partie est déjà lancée.' } };
      }
      if (url.includes('admin=true')) return { body: { ...activeGame, isStarted: false } };
      return undefined;
    });
    const user = userEvent.setup();
    render(<AdminPanel />);
    await user.click(await screen.findByRole('button', { name: /lancer la partie/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('La partie est déjà lancée.');
  });

  it('demande confirmation avant la déconnexion du gardien (qui ferme la partie)', async () => {
    const fetchMock = mockFetch((url) => (url.includes('admin=true') ? { body: activeGame } : { body: { success: true } }));
    const user = userEvent.setup();
    render(<AdminPanel />);
    await user.click(await screen.findByRole('button', { name: 'Se déconnecter' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Se déconnecter ?' });
    await user.click(within(dialog).getByRole('button', { name: 'Annuler' }));
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('admin-logout'))).toBe(false);
    expect(useGameStore.getState().isAdmin).toBe(true);
  });
});
