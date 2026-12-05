import { useRef, useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, ChevronUp } from 'lucide-react';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const LETTER_HEIGHT = 20; // Distance virtuelle (px) parcourue par lettre pendant l'inertie
const DRAG_THRESHOLD = 16; // Distance (px) de glissé pour passer d'une lettre
const TAP_TOLERANCE = 6; // En dessous : le geste est un tap, pas un glissé

interface CryptexWheelProps {
  currentLetter: string;
  onChange: (letter: string) => void;
  isLocked: boolean;
  isCorrect?: boolean;
  index: number;
  /** Nombre total de roues (annoncé aux lecteurs d'écran). */
  total?: number;
  /** Demande de déplacer le focus vers la roue voisine (-1 gauche, 1 droite). */
  onNavigate?: (direction: -1 | 1) => void;
  /** Entrée sur une roue : valider la combinaison. */
  onSubmit?: () => void;
  /** Référence vers l'élément focusable de la roue (navigation clavier). */
  focusRef?: (el: HTMLDivElement | null) => void;
  /** id d'un texte d'aide commun (aria-describedby). */
  describedBy?: string;
}

export function CryptexWheel({
  currentLetter,
  onChange,
  isLocked,
  isCorrect,
  index,
  total = 6,
  onNavigate,
  onSubmit,
  focusRef,
  describedBy,
}: CryptexWheelProps) {
  const velocityRef = useRef(0);
  const lastYRef = useRef(0);
  const startYRef = useRef(0);
  const maxMoveRef = useRef(0);
  const lastTimeRef = useRef(0);
  const animationRef = useRef<number | undefined>(undefined);
  const accumulatorRef = useRef(0);

  const [isDragging, setIsDragging] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(() => Math.max(0, LETTERS.indexOf(currentLetter)));
  // Index courant lisible de façon synchrone : plusieurs changements dans la même frame s'additionnent
  const indexRef = useRef(currentIndex);
  const [visualOffset, setVisualOffset] = useState(0);

  // Suivre la lettre imposée par le parent (ex. remise à zéro des roues)
  const [prevLetter, setPrevLetter] = useState(currentLetter);
  if (currentLetter !== prevLetter) {
    setPrevLetter(currentLetter);
    const idx = LETTERS.indexOf(currentLetter);
    if (idx !== -1 && idx !== currentIndex) {
      setCurrentIndex(idx);
    }
  }

  useEffect(() => {
    indexRef.current = currentIndex;
  }, [currentIndex]);

  const setLetterIndex = useCallback(
    (newIndex: number) => {
      if (isLocked) return;
      const normalized = (newIndex + LETTERS.length) % LETTERS.length;
      indexRef.current = normalized;
      setCurrentIndex(normalized);
      onChange(LETTERS[normalized]);
    },
    [isLocked, onChange],
  );

  const changeLetter = useCallback(
    (direction: number) => setLetterIndex(indexRef.current + direction),
    [setLetterIndex],
  );

  // Inertie après un glissé rapide
  const animateInertia = useCallback(() => {
    const step = () => {
      velocityRef.current *= 0.94;
      if (Math.abs(velocityRef.current) > 0.3) {
        accumulatorRef.current += velocityRef.current;
        const lettersMoved = Math.trunc(accumulatorRef.current / LETTER_HEIGHT);
        if (lettersMoved !== 0) {
          accumulatorRef.current -= lettersMoved * LETTER_HEIGHT;
          changeLetter(lettersMoved);
        }
        setVisualOffset(-accumulatorRef.current * 0.7);
        animationRef.current = requestAnimationFrame(step);
      } else {
        velocityRef.current = 0;
        accumulatorRef.current = 0;
        setVisualOffset(0);
      }
    };
    step();
  }, [changeLetter]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isLocked) return;
    if (animationRef.current) cancelAnimationFrame(animationRef.current);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    setIsDragging(true);
    startYRef.current = e.clientY;
    lastYRef.current = e.clientY;
    maxMoveRef.current = 0;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
    accumulatorRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || isLocked) return;
    const now = performance.now();
    const deltaY = lastYRef.current - e.clientY;
    const deltaTime = now - lastTimeRef.current;
    maxMoveRef.current = Math.max(maxMoveRef.current, Math.abs(e.clientY - startYRef.current));
    if (deltaTime > 0) velocityRef.current = (deltaY / deltaTime) * 20;

    accumulatorRef.current += deltaY;
    const lettersMoved = Math.trunc(accumulatorRef.current / DRAG_THRESHOLD);
    if (lettersMoved !== 0) {
      accumulatorRef.current -= lettersMoved * DRAG_THRESHOLD;
      changeLetter(lettersMoved);
    }
    setVisualOffset(-accumulatorRef.current * 0.65);
    lastYRef.current = e.clientY;
    lastTimeRef.current = now;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);

    // Tap : la moitié haute fait apparaître la lettre du dessus, la moitié basse celle du dessous
    if (maxMoveRef.current < TAP_TOLERANCE) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relY = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      if (relY < 0.38) changeLetter(-1);
      else if (relY > 0.62) changeLetter(1);
      setVisualOffset(0);
      accumulatorRef.current = 0;
      return;
    }

    if (Math.abs(velocityRef.current) > 1.5) {
      animationRef.current = requestAnimationFrame(animateInertia);
    } else {
      setVisualOffset(0);
      accumulatorRef.current = 0;
    }
  };

  const handlePointerCancel = () => {
    setIsDragging(false);
    setVisualOffset(0);
    accumulatorRef.current = 0;
  };

  // Molette de souris / pavé tactile
  const handleWheel = (e: React.WheelEvent) => {
    if (isLocked || e.deltaY === 0) return;
    changeLetter(e.deltaY > 0 ? 1 : -1);
  };

  // Clavier : flèches, Début/Fin, Page, saisie directe d'une lettre
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const key = e.key;
    if (key === 'ArrowLeft') {
      e.preventDefault();
      onNavigate?.(-1);
      return;
    }
    if (key === 'ArrowRight') {
      e.preventDefault();
      onNavigate?.(1);
      return;
    }
    if (key === 'Enter') {
      e.preventDefault();
      onSubmit?.();
      return;
    }
    if (isLocked) return;
    if (key === 'ArrowUp') changeLetter(-1);
    else if (key === 'ArrowDown') changeLetter(1);
    else if (key === 'PageUp') changeLetter(-5);
    else if (key === 'PageDown') changeLetter(5);
    else if (key === 'Home') setLetterIndex(0);
    else if (key === 'End') setLetterIndex(LETTERS.length - 1);
    else if (key === 'Backspace') onNavigate?.(-1);
    else if (/^[a-z]$/i.test(key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
      setLetterIndex(LETTERS.indexOf(key.toUpperCase()));
      onNavigate?.(1);
    } else return;
    e.preventDefault();
  };

  useEffect(() => {
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, []);

  const visibleLetters = [-2, -1, 0, 1, 2].map((offset) => ({
    letter: LETTERS[(currentIndex + offset + LETTERS.length) % LETTERS.length],
    offset,
  }));

  const borderColor =
    isCorrect === true ? '#22c55e' : isCorrect === false ? '#ef4444' : isDragging ? '#d4af37' : '#b87333';
  const glow =
    isCorrect === true
      ? '0 0 20px rgba(34, 197, 94, 0.6), 0 0 40px rgba(34, 197, 94, 0.3)'
      : isDragging
        ? '0 0 26px rgba(212, 175, 55, 0.45), 0 8px 25px rgba(0,0,0,0.5)'
        : '0 8px 25px rgba(0,0,0,0.5)';

  const centerColor = isCorrect === true ? '#4ade80' : isCorrect === false ? '#fca5a5' : '#fbf1de';
  const label = `Roue ${index + 1} sur ${total}`;

  // Fond propre aux flèches : lisibles quel que soit le dégradé du laiton derrière (contraste > 4.5:1)
  const stepButton =
    'flex h-11 w-full items-center justify-center rounded-lg border border-amber-900/70 bg-stone-950/80 text-amber-300 ' +
    'shadow-inner transition-colors hover:bg-stone-900 hover:text-amber-200 active:bg-amber-950 ' +
    'disabled:opacity-40 disabled:hover:bg-stone-950/80';

  return (
    <motion.div
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.06, duration: 0.3 }}
      className="relative flex flex-shrink-0 flex-col items-center gap-1"
      style={{ width: 'var(--wheel-w, 3.5rem)' }}
    >
      <button
        type="button"
        tabIndex={-1}
        className={stepButton}
        onClick={() => changeLetter(-1)}
        disabled={isLocked}
        aria-label={`${label} : lettre précédente`}
      >
        <ChevronUp className="h-6 w-6" strokeWidth={2.75} aria-hidden="true" />
      </button>

      <div
        ref={focusRef}
        role="spinbutton"
        tabIndex={isLocked ? -1 : 0}
        aria-label={label}
        aria-describedby={describedBy}
        aria-valuemin={1}
        aria-valuemax={LETTERS.length}
        aria-valuenow={currentIndex + 1}
        aria-valuetext={LETTERS[currentIndex]}
        aria-disabled={isLocked || undefined}
        data-wheel={index}
        className={`
          relative w-full select-none overflow-hidden rounded-xl outline-none
          focus-visible:ring-4 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-stone-900
          ${isLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}
        `}
        style={{
          height: 'calc(var(--wheel-w, 3.5rem) * 2.3)',
          touchAction: 'none', // le geste vertical est géré par la roue, pas par le scroll de la page
          border: `3px solid ${borderColor}`,
          boxShadow: glow,
          transition: 'box-shadow 0.15s, border-color 0.15s',
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onWheel={handleWheel}
        onKeyDown={handleKeyDown}
      >
        {/* Bois et laiton */}
        <div
          className="absolute inset-0"
          aria-hidden="true"
          style={{
            background: `linear-gradient(180deg,
              #a0522d 0%, #8b4513 8%, #6b3410 20%, #4a2508 35%,
              #3d1f08 50%, #4a2508 65%, #6b3410 80%, #8b4513 92%, #a0522d 100%
            )`,
          }}
        />

        {/* Fenêtre des lettres */}
        <div
          className="absolute inset-x-1 inset-y-2 rounded-lg"
          aria-hidden="true"
          style={{
            background: 'radial-gradient(ellipse at 50% 30%, #1f1a14 0%, #0f0d0a 100%)',
            boxShadow: 'inset 0 6px 14px rgba(0,0,0,0.85), inset 0 -6px 14px rgba(0,0,0,0.85)',
          }}
        >
          <div
            className="absolute inset-0 flex items-center justify-center overflow-hidden"
            style={{ transform: `translateY(${visualOffset}px)` }}
          >
            {visibleLetters.map(({ letter, offset }) => {
              const isCenter = offset === 0;
              const absOffset = Math.abs(offset);
              // Les lettres ±2 ne servent qu'à fluidifier le glissé : masquées au repos pour éviter les lettres tronquées
              const opacity = isCenter ? 1 : absOffset === 1 ? 0.6 : isDragging ? 0.2 : 0;
              const scale = isCenter ? 1 : 1 - absOffset * 0.2;
              return (
                <span
                  key={offset}
                  className="absolute font-display font-bold leading-none"
                  style={{
                    fontSize: 'calc(var(--wheel-w, 3.5rem) * 0.56)',
                    transform: `translateY(calc(var(--wheel-w, 3.5rem) * ${offset * 0.52})) scale(${scale})`,
                    opacity,
                    color: isCenter ? centerColor : '#c9b48f',
                    textShadow: isCenter
                      ? isCorrect === true
                        ? '0 0 18px rgba(74, 222, 128, 0.8)'
                        : '0 0 14px rgba(212, 175, 55, 0.55), 0 2px 4px rgba(0,0,0,0.8)'
                      : 'none',
                  }}
                >
                  {letter}
                </span>
              );
            })}
          </div>

          {/* Bande de lecture centrale */}
          <div
            className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2"
            style={{
              height: 'calc(var(--wheel-w, 3.5rem) * 0.66)',
              background:
                'linear-gradient(180deg, transparent 0%, rgba(212,175,55,0.1) 30%, rgba(212,175,55,0.16) 50%, rgba(212,175,55,0.1) 70%, transparent 100%)',
              borderTop: '1px solid rgba(212, 175, 55, 0.45)',
              borderBottom: '1px solid rgba(212, 175, 55, 0.45)',
            }}
          />
        </div>

        {/* Capuchons laiton */}
        <div
          className="pointer-events-none absolute top-0 inset-x-0 h-2"
          aria-hidden="true"
          style={{ background: 'linear-gradient(180deg, #deb887 0%, #b87333 60%, #8b4513 100%)' }}
        />
        <div
          className="pointer-events-none absolute bottom-0 inset-x-0 h-2"
          aria-hidden="true"
          style={{ background: 'linear-gradient(0deg, #654321 0%, #8b4513 40%, #cd853f 100%)' }}
        />
      </div>

      <button
        type="button"
        tabIndex={-1}
        className={stepButton}
        onClick={() => changeLetter(1)}
        disabled={isLocked}
        aria-label={`${label} : lettre suivante`}
      >
        <ChevronDown className="h-6 w-6" strokeWidth={2.75} aria-hidden="true" />
      </button>
    </motion.div>
  );
}
