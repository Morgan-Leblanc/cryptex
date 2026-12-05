import { motion } from 'framer-motion';
import { Flag, Home } from 'lucide-react';
import { useGameStore } from '../stores/gameStore';

/** Écran joueur affiché quand l'admin a terminé la partie. */
export function GameEnded() {
  const forceLogout = useGameStore((state) => state.forceLogout);

  return (
    <div className="min-h-screen min-h-[100dvh] flex items-center justify-center p-4 sm:p-6 relative overflow-hidden bg-stone-texture">
      <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-md rounded-2xl p-6 sm:p-8 text-center"
        role="status"
        style={{
          background: 'linear-gradient(180deg, rgba(30, 27, 22, 0.95) 0%, rgba(20, 18, 15, 0.98) 100%)',
          border: '1px solid rgba(139, 105, 20, 0.3)',
          boxShadow: '0 0 60px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(212, 175, 55, 0.1)',
        }}
      >
        <Flag className="w-12 h-12 text-amber-400 mx-auto mb-4" aria-hidden="true" />
        <h1 className="font-display text-2xl text-amber-200 mb-2">Partie terminée</h1>
        <p className="text-amber-200/90 mb-6">L'administrateur a mis fin à la partie. Merci d'avoir joué !</p>
        <button
          onClick={forceLogout}
          className="inline-flex min-h-12 items-center gap-2 px-5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-semibold transition-colors"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          Retour à l'accueil
        </button>
      </motion.div>
    </div>
  );
}
