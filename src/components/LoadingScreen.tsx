import { Loader2 } from 'lucide-react';

/** Écran de chargement plein écran, annoncé aux lecteurs d'écran. */
export function LoadingScreen({ label = 'Chargement…' }: { label?: string }) {
  return (
    <div className="min-h-screen min-h-[100dvh] flex items-center justify-center bg-stone-texture" role="status" aria-live="polite">
      <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />
      <div className="relative flex flex-col items-center gap-4">
        <div
          className="w-16 h-16 rounded-full p-1"
          aria-hidden="true"
          style={{
            background: 'conic-gradient(from 0deg, #3d1f08, #8b4513, #d4af37, #8b4513, #3d1f08)',
            boxShadow: '0 0 30px rgba(212, 175, 55, 0.3)',
          }}
        >
          <div className="w-full h-full rounded-full flex items-center justify-center bg-stone-950/85">
            <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
          </div>
        </div>
        <p className="font-body text-amber-200/90">{label}</p>
      </div>
    </div>
  );
}
