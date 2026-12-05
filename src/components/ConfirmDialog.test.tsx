import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from './ConfirmDialog';

function renderDialog(props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog
      open
      title="Terminer la partie ?"
      description="Action définitive."
      confirmLabel="Terminer définitivement"
      onConfirm={onConfirm}
      onCancel={onCancel}
      {...props}
    />,
  );
  return { onConfirm, onCancel };
}

describe('ConfirmDialog', () => {
  it("s'ouvre en alertdialog avec le focus sur « Annuler »", () => {
    renderDialog();
    expect(screen.getByRole('alertdialog', { name: 'Terminer la partie ?' })).toHaveAccessibleDescription('Action définitive.');
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
  });

  it('Échap annule, le bouton de confirmation confirme', async () => {
    const user = userEvent.setup();
    const { onConfirm, onCancel } = renderDialog();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Terminer définitivement' }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('garde le focus dans la boîte avec Tab', async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Terminer définitivement' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus();
  });
});
