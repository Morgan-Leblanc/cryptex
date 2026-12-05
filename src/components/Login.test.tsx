import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Login } from './Login';
import { useGameStore } from '../stores/gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

beforeEach(() => {
  useGameStore.setState(initial, true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Login', () => {
  it('fait rejoindre un joueur', async () => {
    const fetchMock = mockFetch(() => ({ body: { success: true, game: { id: 'g', accessCode: 'ABC123', isStarted: false } } }));
    render(<Login />);
    const submit = screen.getByRole('button', { name: /partir à l'aventure/i });
    expect(submit).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/nom d'explorateur/i), 'Alice');
    expect(screen.queryByPlaceholderText('••••••••')).not.toBeInTheDocument();
    await userEvent.click(submit);

    expect(fetchMock).toHaveBeenCalledWith('/api/game?action=join', expect.objectContaining({ method: 'POST' }));
    expect(useGameStore.getState().user?.username).toBe('Alice');
  });

  it("demande un mot de passe pour l'admin et affiche l'erreur", async () => {
    mockFetch(() => ({ status: 401, body: { error: 'Invalid credentials', message: 'Mot de passe incorrect' } }));
    render(<Login />);
    await userEvent.type(screen.getByLabelText(/nom d'explorateur/i), 'admin2026');
    await userEvent.type(screen.getByPlaceholderText('••••••••'), 'mauvais');
    await userEvent.click(screen.getByRole('button', { name: /partir à l'aventure/i }));
    expect(await screen.findByText('Mot de passe incorrect')).toBeInTheDocument();
    expect(useGameStore.getState().isAdmin).toBe(false);
  });
});
