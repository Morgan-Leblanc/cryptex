import { useEffect, useRef } from 'react';
import { useGameStore } from '../stores/gameStore';
import { API_BASE } from '../lib/api';

export const SYNC_INTERVAL_MS = 2000;

interface PublicGameState {
  isStarted?: boolean;
  accessCode?: string | null;
  resetAt?: string | null;
}

/**
 * Synchronise la salle d'attente avec le serveur par polling (compatible serverless) :
 * lancement de la partie, reset ou fin de partie par l'admin.
 */
export function useGameSync() {
  const {
    isAuthenticated,
    user,
    isAdmin,
    isWaitingForStart,
    setWaitingForStart,
    accessCode: storedAccessCode,
    markGameEnded,
  } = useGameStore();

  const lastIsStartedRef = useRef<boolean | null>(null);
  const lastAccessCodeRef = useRef<string | null>(null);
  const lastResetAtRef = useRef<string | null>(null);

  useEffect(() => {
    if (storedAccessCode) {
      lastAccessCodeRef.current = storedAccessCode;
    }
  }, [storedAccessCode]);

  useEffect(() => {
    if (!isAuthenticated || !user || isAdmin || !isWaitingForStart) return;

    let cancelled = false;

    const applyState = (gameState: PublicGameState) => {
      const currentIsStarted = gameState.isStarted ?? false;
      const currentAccessCode = gameState.accessCode ?? null;
      const currentResetAt = gameState.resetAt ?? null;

      // Reset ou fin de partie par l'admin : resetAt a changé depuis la dernière synchro
      if (currentResetAt && currentResetAt !== lastResetAtRef.current && lastResetAtRef.current !== null) {
        markGameEnded();
        return;
      }
      lastResetAtRef.current = currentResetAt;

      // Partie supprimée : plus de code d'accès alors qu'on en avait un
      if (lastAccessCodeRef.current && !currentAccessCode) {
        markGameEnded();
        return;
      }
      lastAccessCodeRef.current = currentAccessCode;

      if (currentIsStarted !== lastIsStartedRef.current) {
        lastIsStartedRef.current = currentIsStarted;
        if (currentIsStarted) {
          setWaitingForStart(false);
        } else if (currentAccessCode) {
          setWaitingForStart(true);
        }
      }
    };

    const poll = async () => {
      try {
        const response = await fetch(API_BASE);
        if (!response.ok || cancelled) return;
        applyState((await response.json()) as PublicGameState);
      } catch (error) {
        console.error('Game sync failed:', error);
      }
    };

    void poll();
    const interval = setInterval(poll, SYNC_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isAuthenticated, isAdmin, isWaitingForStart, setWaitingForStart, user, markGameEnded]);
}
