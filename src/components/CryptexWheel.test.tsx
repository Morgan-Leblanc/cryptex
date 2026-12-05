import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CryptexWheel } from './CryptexWheel';

function wheelArea(container: HTMLElement) {
  return container.querySelector('[style*="touch-action"]') as HTMLElement;
}

describe('CryptexWheel', () => {
  it('fait tourner la roue à la molette', () => {
    const onChange = vi.fn();
    const { container } = render(<CryptexWheel currentLetter="A" onChange={onChange} isLocked={false} index={0} />);
    fireEvent.wheel(wheelArea(container), { deltaY: 100 });
    expect(onChange).toHaveBeenLastCalledWith('B');
    fireEvent.wheel(wheelArea(container), { deltaY: -100 });
    expect(onChange).toHaveBeenLastCalledWith('A');
    fireEvent.wheel(wheelArea(container), { deltaY: -100 });
    expect(onChange).toHaveBeenLastCalledWith('Z');
  });

  it('ignore les interactions quand elle est verrouillée', async () => {
    const onChange = vi.fn();
    const { container } = render(<CryptexWheel currentLetter="C" onChange={onChange} isLocked index={0} />);
    fireEvent.wheel(wheelArea(container), { deltaY: 100 });
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /lettre suivante/ })).toBeDisabled();
    expect(screen.getByRole('spinbutton')).toHaveAttribute('tabindex', '-1');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('suit la lettre imposée par le parent', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(
      <CryptexWheel currentLetter="M" onChange={onChange} isLocked={false} index={0} />,
    );
    rerender(<CryptexWheel currentLetter="A" onChange={onChange} isLocked={false} index={0} />);
    fireEvent.wheel(wheelArea(container), { deltaY: 100 });
    expect(onChange).toHaveBeenLastCalledWith('B');
  });

  it('expose un spinbutton accessible qui annonce la lettre courante', () => {
    render(<CryptexWheel currentLetter="K" onChange={vi.fn()} isLocked={false} index={2} total={6} />);
    const wheel = screen.getByRole('spinbutton', { name: 'Roue 3 sur 6' });
    expect(wheel).toHaveAttribute('aria-valuetext', 'K');
    expect(wheel).toHaveAttribute('tabindex', '0');
  });

  it('se pilote au clavier : flèches, Début/Fin, Entrée', async () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<CryptexWheel currentLetter="A" onChange={onChange} onSubmit={onSubmit} isLocked={false} index={0} />);
    const wheel = screen.getByRole('spinbutton');
    wheel.focus();
    await user.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith('B');
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(onChange).toHaveBeenLastCalledWith('Z');
    await user.keyboard('{Home}');
    expect(onChange).toHaveBeenLastCalledWith('A');
    await user.keyboard('{End}');
    expect(onChange).toHaveBeenLastCalledWith('Z');
    expect(wheel).toHaveAttribute('aria-valuetext', 'Z');
    await user.keyboard('{Enter}');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('saisie directe : une lettre tapée règle la roue et passe à la suivante', async () => {
    const onChange = vi.fn();
    const onNavigate = vi.fn();
    const user = userEvent.setup();
    render(<CryptexWheel currentLetter="A" onChange={onChange} onNavigate={onNavigate} isLocked={false} index={0} />);
    screen.getByRole('spinbutton').focus();
    await user.keyboard('r');
    expect(onChange).toHaveBeenLastCalledWith('R');
    expect(onNavigate).toHaveBeenLastCalledWith(1);
    await user.keyboard('{ArrowLeft}');
    expect(onNavigate).toHaveBeenLastCalledWith(-1);
  });

  it('change de lettre avec les flèches tactiles au-dessus et au-dessous', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<CryptexWheel currentLetter="M" onChange={onChange} isLocked={false} index={0} />);
    await user.click(screen.getByRole('button', { name: /lettre suivante/ }));
    expect(onChange).toHaveBeenLastCalledWith('N');
    await user.click(screen.getByRole('button', { name: /lettre précédente/ }));
    expect(onChange).toHaveBeenLastCalledWith('M');
  });

  it('un tap sur le haut ou le bas de la roue fait défiler d’une lettre', () => {
    const onChange = vi.fn();
    const { container } = render(<CryptexWheel currentLetter="M" onChange={onChange} isLocked={false} index={0} />);
    const drum = wheelArea(container);
    drum.getBoundingClientRect = () => ({ top: 0, height: 100, left: 0, width: 50, right: 50, bottom: 100, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.pointerDown(drum, { clientY: 90, pointerId: 1 });
    fireEvent.pointerUp(drum, { clientY: 90, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith('N');
    fireEvent.pointerDown(drum, { clientY: 10, pointerId: 1 });
    fireEvent.pointerUp(drum, { clientY: 10, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith('M');
  });
});
