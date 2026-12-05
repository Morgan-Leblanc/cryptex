import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CodeEntry } from './CodeEntry';
import { useGameStore } from '../stores/gameStore';
import { mockFetch } from '../test/fetch';

const initial = useGameStore.getState();

beforeEach(() => {
  useGameStore.setState(initial, true);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('CodeEntry', () => {
  it('étiquette chaque case et accepte un code collé', async () => {
    const fetchMock = mockFetch((url) =>
      url.includes('validate-code') ? { body: { success: true, gameId: 'g1' } } : undefined,
    );
    const user = userEvent.setup();
    render(<CodeEntry />);
    expect(screen.getByRole('group', { name: 'Code de la partie' })).toBeInTheDocument();
    const first = screen.getByLabelText('Caractère 1 sur 6');
    await user.click(first);
    await user.paste('ab-12c3');

    expect(screen.getByLabelText('Caractère 6 sur 6')).toHaveValue('3');
    await vi.waitFor(() => expect(useGameStore.getState().accessCode).toBe('AB12C3'));
    expect(fetchMock).toHaveBeenCalledWith('/api/game?action=validate-code', expect.objectContaining({ method: 'POST' }));
  });

  it('annonce une erreur de code', async () => {
    mockFetch(() => ({ status: 401, body: { error: 'Invalid code', message: 'Code invalide' } }));
    const user = userEvent.setup();
    render(<CodeEntry />);
    await user.click(screen.getByLabelText('Caractère 1 sur 6'));
    await user.keyboard('ZZZ999');
    expect(await screen.findByRole('alert')).toHaveTextContent('Code invalide');
  });
});
