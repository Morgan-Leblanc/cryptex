import { useEffect, useId, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Loader2 } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'neutral';
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Boîte de confirmation accessible (alertdialog) pour les actions destructives :
 * focus sur « Annuler » à l'ouverture, Échap pour fermer, focus restauré à la fermeture.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Annuler',
  tone = 'danger',
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Référence stable : le parent passe souvent une fonction recréée à chaque rendu
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancelRef.current();
      } else if (e.key === 'Tab') {
        // Piège de focus minimal entre les deux boutons
        const focusables = [cancelRef.current, confirmRef.current].filter(Boolean) as HTMLElement[];
        const idx = focusables.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        const next = e.shiftKey ? (idx <= 0 ? focusables.length - 1 : idx - 1) : (idx + 1) % focusables.length;
        focusables[next]?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open]);

  const confirmClass =
    tone === 'danger'
      ? 'bg-red-700 hover:bg-red-600 text-white border border-red-500'
      : 'bg-amber-500 hover:bg-amber-400 text-stone-950 border border-amber-300';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4 bg-stone-950/80 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !isPending) onCancel();
          }}
        >
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="card-parchment w-full max-w-sm p-6 text-left"
          >
            <div className="flex items-start gap-3 mb-5">
              <span
                className={`mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${
                  tone === 'danger' ? 'bg-red-900/60 text-red-300' : 'bg-amber-900/60 text-amber-300'
                }`}
                aria-hidden="true"
              >
                <AlertTriangle className="h-5 w-5" />
              </span>
              <div>
                <h2 id={titleId} className="font-display text-lg font-bold text-amber-100">
                  {title}
                </h2>
                <p id={descId} className="mt-1 text-sm leading-relaxed text-stone-300">
                  {description}
                </p>
              </div>
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                ref={cancelRef}
                type="button"
                onClick={onCancel}
                disabled={isPending}
                className="min-h-11 rounded-lg border border-stone-600 bg-stone-800 px-4 text-sm font-display text-stone-200 hover:bg-stone-700 disabled:opacity-50"
              >
                {cancelLabel}
              </button>
              <button
                ref={confirmRef}
                type="button"
                onClick={onConfirm}
                disabled={isPending}
                className={`min-h-11 inline-flex items-center justify-center gap-2 rounded-lg px-4 text-sm font-display font-semibold disabled:opacity-60 ${confirmClass}`}
              >
                {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
