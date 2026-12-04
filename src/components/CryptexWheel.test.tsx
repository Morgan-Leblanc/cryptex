import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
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

  it('ignore les interactions quand elle est verrouillée', () => {
    const onChange = vi.fn();
    const { container } = render(<CryptexWheel currentLetter="C" onChange={onChange} isLocked index={0} />);
    fireEvent.wheel(wheelArea(container), { deltaY: 100 });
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
});
