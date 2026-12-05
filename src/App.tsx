import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CodeEntry } from './components/CodeEntry';
import { Login } from './components/Login';
import { CryptexGame } from './components/CryptexGame';
import { Victory } from './components/Victory';
import { AdminPanel } from './components/AdminPanel';
import { WaitingRoom } from './components/WaitingRoom';
import { GameEnded } from './components/GameEnded';
import { useGameStore } from './stores/gameStore';
import { useGameSync } from './hooks/useGameSync';
import { Loader2 } from 'lucide-react';

function App() {
  const { isAuthenticated, session, isAdmin, isWaitingForStart, gameEnded, user, accessCode, checkReconnect } = useGameStore();
  // Zustand persist (localStorage) s'hydrate de façon synchrone ; on écoute quand même la fin d'hydratation.
  const [isHydrated, setIsHydrated] = useState(() => useGameStore.persist.hasHydrated());
  const [reconnectDone, setReconnectDone] = useState(false);

  // Synchronise la salle d'attente avec le serveur (désactivé hors salle d'attente)
  useGameSync();

  useEffect(() => useGameStore.persist.onFinishHydration(() => setIsHydrated(true)), []);

  // Reconnexion automatique (une tentative) si l'utilisateur était connecté avant un rechargement
  const needsReconnect = isHydrated && !!user && !isAdmin && !!accessCode && !session;
  useEffect(() => {
    if (!needsReconnect || reconnectDone) return;
    let active = true;
    checkReconnect().finally(() => {
      if (active) setReconnectDone(true);
    });
    return () => {
      active = false;
    };
  }, [needsReconnect, reconnectDone, checkReconnect]);
  const isReconnecting = needsReconnect && !reconnectDone;

  // Déterminer quelle vue afficher basé sur l'état SANS JAMAIS MODIFIER L'ÉTAT
  const renderView = () => {
    // Si pas encore hydraté, on attend
    if (!isHydrated || isReconnecting) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-stone-950">
          <div className="text-center">
            <Loader2 className="w-8 h-8 text-amber-500 animate-spin mx-auto mb-4" />
            <p className="text-amber-700">Chargement...</p>
          </div>
        </div>
      );
    }

    // Pas authentifié → écran de code
    if (!isAuthenticated) {
      return <CodeEntry key="code" />;
    }

    // Authentifié mais pas de user → login
    if (!user) {
      return <Login key="login" />;
    }

    // Admin → panneau admin (pas besoin de session pour l'admin)
    if (isAdmin) {
      return <AdminPanel key="admin" />;
    }

    // Partie terminée par l'admin → écran de fin (retour à l'accueil)
    if (gameEnded) {
      return <GameEnded key="ended" />;
    }

    // User mais pas de session → login (reconnexion échouée)
    if (!session) {
      return <Login key="login" />;
    }

    // Partie terminée → victoire
    if (session.isComplete) {
      return <Victory key="victory" />;
    }

    // En attente du lancement → waiting room
    if (isWaitingForStart) {
      return <WaitingRoom key="waiting" />;
    }

    // Sinon → jeu
    return <CryptexGame key="game" />;
  };

  // Créer une clé stable basée sur la vue actuelle (pas sur tous les états)
  const viewKey = (() => {
    if (!isHydrated || isReconnecting) return 'loading';
    if (!isAuthenticated) return 'code';
    if (!user) return 'login';
    if (isAdmin) return 'admin';
    if (gameEnded) return 'ended';
    if (!session) return 'login';
    if (session.isComplete) return 'victory';
    if (isWaitingForStart) return 'waiting';
    return 'game';
  })();

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={viewKey}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.3 }}
        className="min-h-screen"
      >
        {renderView()}
      </motion.div>
    </AnimatePresence>
  );
}

export default App;
