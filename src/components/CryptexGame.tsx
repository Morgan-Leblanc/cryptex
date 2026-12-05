import { useState, useEffect, useCallback, useRef, useId, type CSSProperties } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy,
  RotateCcw,
  Clock,
  LogOut,
  Check,
  Loader2,
  Lightbulb,
  AlertCircle,
  WifiOff,
} from 'lucide-react';
import { CryptexWheel } from './CryptexWheel';
import { ConfirmDialog } from './ConfirmDialog';
import { LoadingScreen } from './LoadingScreen';
import { useGameStore } from '../stores/gameStore';
import { API_BASE, jsonHeaders } from '../lib/api';

interface RoundConfig {
  id: number;
  name: string;
  difficulty: string;
  question?: string;
  hints?: string[];
  revealedHints?: number;
  solution?: string;
  solutionLength?: number; // Longueur de la solution pour déterminer le nombre de roues
}

interface GameInfo {
  gameMode: 'free' | 'controlled';
  currentRound: number;
  roundActive: boolean;
}

// Particule de célébration (valeurs aléatoires tirées une seule fois)
function CelebrationParticle({ index }: { index: number }) {
  const [{ left, rise, drift }] = useState(() => ({
    left: 20 + Math.random() * 60,
    rise: -150 - Math.random() * 100,
    drift: (Math.random() - 0.5) * 100,
  }));
  return (
    <motion.div
      className="absolute w-2 h-2 rounded-full"
      aria-hidden="true"
      style={{
        background: index % 2 === 0 ? '#d4af37' : '#22c55e',
        left: `${left}%`,
        bottom: '40%',
      }}
      initial={{ opacity: 0, y: 0, scale: 0 }}
      animate={{
        opacity: [0, 1, 1, 0],
        y: [-50, rise],
        scale: [0, 1, 1, 0],
        x: [0, drift],
      }}
      transition={{
        duration: 2,
        delay: index * 0.1,
        repeat: Infinity,
        repeatDelay: 3,
      }}
    />
  );
}

type Feedback = { kind: 'wrong' | 'error'; message: string } | null;

/** Nombre d'échecs de synchronisation consécutifs avant d'avertir le joueur. */
const SYNC_WARNING_AFTER = 2;

const titleStyle = {
  background: 'linear-gradient(180deg, #f5ede0 0%, #d4af37 100%)',
  WebkitBackgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
} as const;

export function CryptexGame() {
  const { session, user, completeRound, logout, accessCode, markGameEnded } = useGameStore();

  const [rounds, setRounds] = useState<RoundConfig[]>([]);
  const [isLoadingRounds, setIsLoadingRounds] = useState(true);
  const [gameInfo, setGameInfo] = useState<GameInfo>({ gameMode: 'free', currentRound: 0, roundActive: false });
  const [hasFoundCurrentRound, setHasFoundCurrentRound] = useState(false);
  const [syncFailures, setSyncFailures] = useState(0);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [shakeKey, setShakeKey] = useState(0);
  const wheelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const helpId = useId();

  // En mode contrôlé, utiliser currentRound du serveur; sinon utiliser session
  const currentRoundIndex = gameInfo.gameMode === 'controlled'
    ? (gameInfo.currentRound - 1)
    : (session?.currentRound ?? 0);
  const round = rounds[currentRoundIndex];

  // Nombre de roues : solutionLength (joueurs) ou solution.length (admin)
  const wheelCount = round?.solutionLength || round?.solution?.length || 6;

  const [wheels, setWheels] = useState<string[]>(() => Array(6).fill('A'));
  const [isChecking, setIsChecking] = useState(false);
  const roundStartRef = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  const [wheelResults, setWheelResults] = useState<(boolean | null)[]>(() => Array(6).fill(null));
  const [showSuccess, setShowSuccess] = useState(false);
  const [solvedIn, setSolvedIn] = useState(0);

  // État serveur (mode, manche, indices) + état du joueur
  const username = user?.username;
  const fetchGameState = useCallback(async () => {
    try {
      const response = await fetch(API_BASE);
      if (!response.ok) {
        setSyncFailures((n) => n + 1);
        return;
      }
      const data = await response.json();
      setSyncFailures(0);

      // Partie terminée ou supprimée par l'admin : plus de code, partie inactive ou nouvelle partie
      if (!data.accessCode || data.isActive === false || (accessCode && data.accessCode !== accessCode)) {
        markGameEnded();
        return;
      }

      const newRounds = data.rounds || [];
      const revealedHintsData = data.revealedHints || [];
      setRounds(
        newRounds.map((r: RoundConfig, i: number) => ({
          ...r,
          revealedHints: revealedHintsData[i] || 0,
        })),
      );
      setGameInfo({
        gameMode: data.gameMode || 'free',
        currentRound: data.currentRound || 0,
        roundActive: data.roundActive ?? false,
      });

      if (username) {
        try {
          const playerResponse = await fetch(`${API_BASE}/player/${encodeURIComponent(username)}`);
          if (playerResponse.ok) {
            const playerData = await playerResponse.json();
            if (playerData.hasFoundCurrentRound !== undefined) {
              setHasFoundCurrentRound((prev) =>
                prev !== playerData.hasFoundCurrentRound ? playerData.hasFoundCurrentRound : prev,
              );
            }
          }
        } catch {
          // L'état joueur est secondaire : l'état de partie suffit à afficher l'énigme
        }
      }
    } catch (error) {
      console.error('Failed to fetch game state:', error);
      setSyncFailures((n) => n + 1);
    } finally {
      setIsLoadingRounds(false);
    }
  }, [username, accessCode, markGameEnded]);

  // Réinitialise les roues quand la manche (ou sa longueur) change réellement,
  // pas à chaque rafraîchissement du polling (ajustement d'état pendant le rendu).
  const roundKey = gameInfo.gameMode === 'controlled' ? gameInfo.currentRound : (round?.id ?? null);
  const [tracked, setTracked] = useState<{ roundKey: number | null; wheelCount: number }>({
    roundKey: null,
    wheelCount: 6,
  });
  const roundChanged = roundKey !== null && roundKey !== tracked.roundKey;
  const wheelCountChanged = wheelCount !== tracked.wheelCount;
  if (roundChanged || wheelCountChanged || (round && wheels.length !== wheelCount)) {
    setTracked({ roundKey: roundKey ?? tracked.roundKey, wheelCount });
    setWheels(Array(wheelCount).fill('A'));
    setWheelResults(Array(wheelCount).fill(null));
    if (roundChanged || wheelCountChanged) {
      setShowSuccess(false);
      setHasFoundCurrentRound(false);
      setElapsed(0);
      setFeedback(null);
    }
  }

  // Chronomètre de la manche : redémarre à chaque nouvelle manche
  useEffect(() => {
    roundStartRef.current = Date.now();
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - roundStartRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [roundKey, wheelCount]);

  // Polling : lancement de manche, indices, manche suivante, fin de partie, changement de mode
  useEffect(() => {
    const initial = setTimeout(fetchGameState, 0);
    const interval = setInterval(fetchGameState, 2000);
    return () => {
      clearTimeout(initial);
      clearInterval(interval);
    };
  }, [fetchGameState]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleWheelChange = useCallback((index: number, letter: string) => {
    setWheels((prev) => {
      const next = [...prev];
      next[index] = letter;
      return next;
    });
    setWheelResults((prev) => {
      if (prev[index] === null) return prev;
      const next = [...prev];
      next[index] = null;
      return next;
    });
    setFeedback((prev) => (prev?.kind === 'wrong' ? null : prev));
  }, []);

  const focusWheel = useCallback((index: number) => {
    const target = wheelRefs.current[Math.max(0, Math.min(index, wheelRefs.current.length - 1))];
    target?.focus();
  }, []);

  const checkSolution = async () => {
    if (!round || isChecking || showSuccess) return;

    setIsChecking(true);
    setFeedback(null);
    const attempt = wheels.join('');

    try {
      const response = await fetch(`${API_BASE}?action=check`, {
        method: 'POST',
        headers: jsonHeaders(),
        body: JSON.stringify({ username: user?.username, roundId: round.id, solution: attempt }),
      });

      if (response.ok) {
        const data = await response.json();

        if (data.correct && data.solution) {
          const solution = data.solution;
          setWheelResults(wheels.map((letter, i) => letter === solution[i]));
          const timeSeconds = elapsed;
          setSolvedIn(timeSeconds);
          setShowSuccess(true);

          await fetch(`${API_BASE}?action=complete-round`, {
            method: 'POST',
            headers: jsonHeaders(),
            body: JSON.stringify({ username: user?.username, roundId: round.id, timeSeconds }),
          });

          fetchGameState();

          if (gameInfo.gameMode === 'controlled') {
            setHasFoundCurrentRound(true);
          } else {
            // Mode libre : manche suivante après la célébration (temps conservé pour le bilan final)
            setTimeout(() => {
              completeRound(currentRoundIndex, timeSeconds);
              fetchGameState();
            }, 2000);
          }
        } else {
          setShakeKey((k) => k + 1);
          setFeedback({ kind: 'wrong', message: `« ${attempt} » n'ouvre pas le cryptex. Modifiez les roues et réessayez.` });
        }
      } else {
        let errorCode: string | undefined;
        try {
          errorCode = (await response.json()).error;
        } catch {
          // Corps illisible : message générique
        }
        if (errorCode === 'Round not active yet' || errorCode === 'Not the current round') {
          setFeedback({ kind: 'error', message: "Cette épreuve n'est plus ouverte. Synchronisation avec le gardien…" });
          fetchGameState();
        } else {
          setFeedback({ kind: 'error', message: 'La vérification a échoué. Réessayez dans un instant.' });
        }
      }
    } catch (error) {
      console.error('Failed to check solution:', error);
      setFeedback({ kind: 'error', message: 'Connexion impossible. Vérifiez votre réseau puis validez à nouveau.' });
    } finally {
      setIsChecking(false);
    }
  };

  const resetWheels = () => {
    setWheels(Array(wheelCount).fill('A'));
    setWheelResults(Array(wheelCount).fill(null));
    setFeedback(null);
    focusWheel(0);
  };

  const quitDialog = (
    <ConfirmDialog
      open={confirmQuit}
      title="Quitter la partie ?"
      description="Votre progression locale sera effacée. Une fois la partie lancée, vous ne pourrez plus la rejoindre."
      confirmLabel="Quitter la partie"
      cancelLabel="Continuer à jouer"
      onConfirm={() => {
        setConfirmQuit(false);
        void logout();
      }}
      onCancel={() => setConfirmQuit(false)}
    />
  );

  const syncBanner = syncFailures >= SYNC_WARNING_AFTER && (
    <div
      role="status"
      className="relative z-30 flex items-center justify-center gap-2 bg-red-950/90 border-b border-red-800 px-4 py-2 text-sm text-red-100"
    >
      <WifiOff className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
      Connexion au gardien perdue, nouvelle tentative en cours…
    </div>
  );

  if (isLoadingRounds) {
    return <LoadingScreen label="Ouverture du cryptex…" />;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-stone-texture">
        <div className="text-center" role="alert">
          <p className="text-amber-300 mb-4">Session expirée ou invalide</p>
          <button
            onClick={() => void logout()}
            className="min-h-11 px-6 rounded-lg bg-amber-500 text-stone-950 font-display font-semibold hover:bg-amber-400"
          >
            Retour à l'accueil
          </button>
        </div>
      </div>
    );
  }

  const quitButtonClass =
    'inline-flex min-h-11 items-center gap-2 px-5 rounded-lg bg-stone-900/80 border border-stone-600 text-stone-300 hover:text-red-300 hover:border-red-700 transition-colors font-display text-sm';

  if (gameInfo.gameMode === 'controlled' && (!gameInfo.roundActive || gameInfo.currentRound === 0)) {
    const firstRound = gameInfo.currentRound === 0;
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col bg-stone-texture relative overflow-hidden">
        {syncBanner}
        <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
          {[...Array(3)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute rounded-full border border-amber-700/20"
              style={{ width: 150 + i * 100, height: 150 + i * 100 }}
              animate={{ rotate: i % 2 === 0 ? 360 : -360 }}
              transition={{ duration: 20 + i * 10, repeat: Infinity, ease: 'linear' }}
            />
          ))}
        </div>

        <main className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative z-10 text-center max-w-md"
            role="status"
          >
            <div className="relative w-24 h-24 mx-auto mb-6" aria-hidden="true">
              <div
                className="w-full h-full rounded-full flex items-center justify-center"
                style={{
                  background: 'conic-gradient(from 0deg, #3d1f08, #8b4513, #cd7f32, #8b4513, #3d1f08)',
                  boxShadow: '0 0 40px rgba(212, 175, 55, 0.25)',
                }}
              >
                <div
                  className="w-16 h-16 rounded-full flex items-center justify-center"
                  style={{ background: 'radial-gradient(circle at 30% 30%, #2a2418, #0f0d0a)' }}
                >
                  <Clock className="w-8 h-8 text-amber-400" />
                </div>
              </div>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-bold mb-3 tracking-wide" style={titleStyle}>
              {firstRound ? 'La partie a commencé' : `Épreuve ${gameInfo.currentRound} terminée`}
            </h1>
            <p className="text-amber-200/90 mb-2 font-body">
              {firstRound
                ? 'Le gardien va ouvrir la première énigme.'
                : 'Le gardien va ouvrir la prochaine énigme.'}
            </p>
            <p className="flex items-center justify-center gap-2 text-sm text-amber-500 mb-8">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              L'énigme s'affichera ici automatiquement
            </p>
            <button onClick={() => setConfirmQuit(true)} className={quitButtonClass}>
              <LogOut className="w-4 h-4" aria-hidden="true" />
              Quitter la partie
            </button>
          </motion.div>
        </main>
        {quitDialog}
      </div>
    );
  }

  if (gameInfo.gameMode === 'controlled' && hasFoundCurrentRound) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col bg-stone-texture relative overflow-hidden">
        {syncBanner}
        <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />
        {[...Array(20)].map((_, i) => (
          <CelebrationParticle key={i} index={i} />
        ))}

        <main className="flex-1 flex items-center justify-center p-6">
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            className="relative z-10 text-center max-w-md"
            role="status"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.5 }}
              className="relative w-28 h-28 mx-auto mb-6"
              aria-hidden="true"
            >
              <div
                className="w-full h-full rounded-full flex items-center justify-center"
                style={{
                  background: 'conic-gradient(from 0deg, #166534, #22c55e, #4ade80, #22c55e, #166534)',
                  boxShadow: '0 0 50px rgba(34, 197, 94, 0.4)',
                }}
              >
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center"
                  style={{ background: 'radial-gradient(circle at 30% 30%, #166534, #052e16)' }}
                >
                  <Trophy className="w-10 h-10 text-green-300" />
                </div>
              </div>
            </motion.div>

            <h1 className="font-display text-3xl font-bold text-green-400 mb-2 tracking-wide">
              Épreuve {gameInfo.currentRound} résolue
            </h1>
            <p className="text-amber-100 mb-6 text-lg font-body">
              Bravo ! Le gardien ouvrira l'épreuve suivante quand tout le monde sera prêt.
            </p>
            <p className="flex items-center justify-center gap-2 text-amber-400 text-sm">
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              En attente du gardien
            </p>
          </motion.div>
        </main>
      </div>
    );
  }

  if (!round) {
    return (
      <div className="min-h-screen min-h-[100dvh] flex flex-col bg-stone-texture relative overflow-hidden">
        {syncBanner}
        <main className="flex-1 flex items-center justify-center p-6">
          <div className="text-center" role="status">
            <Loader2 className="w-10 h-10 mx-auto mb-4 text-amber-400 animate-spin" aria-hidden="true" />
            <h1 className="font-display text-xl sm:text-2xl font-bold mb-2 tracking-wide" style={titleStyle}>
              Préparation des épreuves…
            </h1>
            <p className="text-amber-200/90 font-body mb-6">Les énigmes arrivent du serveur.</p>
            <button
              onClick={() => fetchGameState()}
              className="min-h-11 px-5 rounded-lg font-display text-sm border border-amber-600 text-amber-200 hover:bg-amber-900/40"
            >
              Réessayer
            </button>
          </div>
        </main>
      </div>
    );
  }

  const revealedHints = round.hints ?? [];
  const wheelStyle = {
    '--wheel-w': `min(4.25rem, calc((100vw - 2.75rem - ${wheels.length - 1} * 0.375rem) / ${wheels.length}))`,
  } as CSSProperties;

  return (
    <div className="min-h-screen min-h-[100dvh] flex flex-col relative overflow-hidden bg-stone-texture">
      <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />

      <header className="relative z-10 px-3 py-2 sm:p-4 border-b border-amber-900/40 bg-stone-950/60 backdrop-blur-sm">
        <div className="max-w-xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {user.avatar ? (
              <img src={user.avatar} alt="" className="w-10 h-10 rounded-full object-cover ring-2 ring-amber-600/60" />
            ) : (
              <div
                className="w-10 h-10 rounded-full flex-shrink-0 flex items-center justify-center"
                aria-hidden="true"
                style={{ background: 'linear-gradient(135deg, #d4af37 0%, #8b6914 100%)' }}
              >
                <span className="font-display font-bold text-stone-900">{user.username.charAt(0).toUpperCase()}</span>
              </div>
            )}
            <p className="text-amber-100 font-display font-semibold truncate">{user.username}</p>
          </div>

          <div className="flex items-center gap-2">
            <div
              className="flex items-center gap-1.5 px-3 min-h-11 rounded-lg border border-amber-900/60 bg-stone-900/80"
              aria-label={`Temps écoulé : ${formatTime(elapsed)}`}
              role="timer"
            >
              <Clock className="w-4 h-4 text-amber-400" aria-hidden="true" />
              <span className="font-display text-amber-200 text-sm tabular-nums" aria-hidden="true">
                {formatTime(elapsed)}
              </span>
            </div>
            <button
              onClick={() => setConfirmQuit(true)}
              className="flex h-11 w-11 items-center justify-center rounded-lg text-amber-300 hover:text-red-300 hover:bg-red-900/30 transition-colors"
              aria-label="Quitter la partie"
              title="Quitter la partie"
            >
              <LogOut className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
      {syncBanner}

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-3 py-5 sm:p-6">
        {/* Énoncé */}
        <motion.section
          key={round.id}
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center mb-5 w-full max-w-md"
          aria-labelledby="round-title"
        >
          <div className="flex items-center justify-center gap-3 mb-2">
            <span className="text-amber-400 text-sm font-display tracking-wide">
              Épreuve {round.id} sur {rounds.length || 6}
            </span>
            <span
              className="px-2.5 py-0.5 text-xs rounded-full font-display border"
              style={{
                background:
                  round.difficulty === 'Expert' ? '#450a0a' : round.difficulty === 'Difficile' ? '#451a03' : '#2a2116',
                borderColor:
                  round.difficulty === 'Expert' ? '#b91c1c' : round.difficulty === 'Difficile' ? '#b45309' : '#8b4513',
                color: round.difficulty === 'Expert' ? '#fecaca' : round.difficulty === 'Difficile' ? '#fcd34d' : '#e8c76a',
              }}
            >
              {round.difficulty}
            </span>
          </div>
          <h1 id="round-title" className="font-display text-3xl md:text-4xl font-bold tracking-wide" style={titleStyle}>
            {round.name}
          </h1>

          {round.question && (
            <p className="mt-4 px-4 py-3 rounded-lg border border-amber-900/60 bg-stone-900/70 text-amber-100 text-base font-body italic leading-relaxed">
              « {round.question} »
            </p>
          )}

          {revealedHints.length > 0 && (
            <div className="mt-3 text-left" aria-live="polite">
              <h2 className="flex items-center justify-center gap-2 mb-2 text-amber-300 text-sm font-display">
                <Lightbulb className="w-4 h-4" aria-hidden="true" />
                {revealedHints.length > 1 ? `Indices du gardien (${revealedHints.length})` : 'Indice du gardien'}
              </h2>
              <ol className="space-y-1.5">
                {revealedHints.map((hint, i) => (
                  <motion.li
                    key={i}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 + i * 0.1 }}
                    className="flex gap-2 px-3 py-2 rounded-lg text-sm border border-amber-800/50 bg-amber-950/40"
                  >
                    <span className="text-amber-400 font-semibold">{i + 1}.</span>
                    <span className="text-amber-100">{hint}</span>
                  </motion.li>
                ))}
              </ol>
            </div>
          )}
        </motion.section>

        {/* Progression */}
        <ol className="flex gap-1.5 mb-5" aria-label="Progression des épreuves">
          {rounds.map((_, i) => {
            const done = !!session?.roundsCompleted[i];
            const current = i === currentRoundIndex;
            const status = current ? 'en cours' : done ? 'réussie' : 'à venir';
            return (
              <li
                key={i}
                aria-label={`Épreuve ${i + 1} : ${status}`}
                aria-current={current ? 'step' : undefined}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center font-display font-bold text-sm border-2"
                style={{
                  background: current ? 'linear-gradient(135deg, #d4af37 0%, #8b6914 100%)' : done ? '#14532d' : '#221d16',
                  borderColor: current ? '#e8c76a' : done ? '#22c55e' : '#5c4a33',
                  color: current ? '#1a1612' : done ? '#86efac' : '#b3a184',
                }}
              >
                {done && !current ? <Check className="w-4 h-4" aria-hidden="true" /> : <span aria-hidden="true">{i + 1}</span>}
              </li>
            );
          })}
        </ol>

        {/* Cryptex */}
        <div className="relative" style={wheelStyle}>
          <div
            key={shakeKey}
            className={`relative rounded-2xl px-2 py-1.5 sm:px-4 sm:py-2 ${shakeKey > 0 ? 'shake' : ''}`}
            role="group"
            aria-label={`Cryptex à ${wheels.length} roues`}
            style={{
              background:
                'linear-gradient(180deg, #8B7355 0%, #CD853F 5%, #DEB887 15%, #D2B48C 25%, #CD853F 40%, #8B7355 60%, #654321 80%, #4A3728 95%, #3D2E1F 100%)',
              boxShadow:
                '0 20px 40px rgba(0,0,0,0.5), 0 10px 20px rgba(0,0,0,0.3), inset 0 2px 4px rgba(255,255,255,0.2), inset 0 -4px 8px rgba(0,0,0,0.3)',
            }}
          >
            <div className="absolute inset-0 rounded-2xl pointer-events-none" style={{ boxShadow: 'inset 0 0 30px rgba(0,0,0,0.4)' }} aria-hidden="true" />
            <div className="flex gap-1.5 relative z-10">
              {wheels.map((letter, index) => (
                <CryptexWheel
                  key={`${round.id}-${index}`}
                  currentLetter={letter}
                  onChange={(l) => handleWheelChange(index, l)}
                  isLocked={showSuccess}
                  isCorrect={wheelResults[index] ?? undefined}
                  index={index}
                  total={wheels.length}
                  describedBy={helpId}
                  focusRef={(el) => {
                    wheelRefs.current[index] = el;
                  }}
                  onNavigate={(dir) => focusWheel(index + dir)}
                  onSubmit={checkSolution}
                />
              ))}
            </div>
          </div>

          {showSuccess && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="absolute inset-0 rounded-2xl pointer-events-none"
              aria-hidden="true"
              style={{ boxShadow: '0 0 60px rgba(74, 222, 128, 0.4), 0 0 100px rgba(74, 222, 128, 0.2)' }}
            />
          )}
        </div>

        <p id={helpId} className="text-amber-300/90 text-sm mt-3 text-center max-w-xs">
          Glissez ou touchez une roue. Au clavier : flèches, ou tapez directement les lettres.
        </p>

        {/* Retour de validation */}
        <div className="min-h-[3.5rem] mt-3 w-full max-w-md flex items-center justify-center" aria-live="assertive">
          {feedback && (
            <motion.p
              key={`${feedback.kind}-${shakeKey}`}
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className={`flex items-start gap-2 px-4 py-2 rounded-lg text-sm border ${
                feedback.kind === 'wrong'
                  ? 'bg-red-950/70 border-red-800 text-red-100'
                  : 'bg-amber-950/70 border-amber-700 text-amber-100'
              }`}
            >
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
              {feedback.message}
            </motion.p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3 mt-2">
          <button
            onClick={resetWheels}
            disabled={showSuccess}
            className="flex min-h-12 items-center gap-2 px-4 rounded-xl font-display text-base bg-stone-800/80 border border-stone-600 text-stone-200 hover:border-stone-400 active:bg-stone-700 transition-colors disabled:opacity-50"
            aria-label="Remettre toutes les roues sur A"
          >
            <RotateCcw className="w-5 h-5" aria-hidden="true" />
            <span>Effacer</span>
          </button>

          <button
            onClick={checkSolution}
            disabled={isChecking || showSuccess}
            aria-busy={isChecking}
            className={`flex min-h-12 min-w-36 items-center justify-center gap-2 px-6 rounded-xl font-display font-semibold text-base transition-colors ${
              isChecking || showSuccess
                ? 'bg-stone-800 text-stone-300 cursor-not-allowed'
                : 'bg-gradient-to-b from-amber-400 to-amber-600 text-stone-950 hover:from-amber-300 hover:to-amber-500 shadow-lg shadow-amber-900/30'
            }`}
          >
            {isChecking ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                <span>Vérification…</span>
              </>
            ) : showSuccess ? (
              <>
                <Check className="w-5 h-5" aria-hidden="true" />
                <span>Réussi</span>
              </>
            ) : (
              <span>Valider</span>
            )}
          </button>
        </div>
      </main>

      <AnimatePresence>
        {showSuccess && gameInfo.gameMode !== 'controlled' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/90 backdrop-blur-sm p-4"
            role="status"
          >
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 15 }}
              className="text-center"
            >
              <div
                className="inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-green-400 to-green-600 mb-4 sm:mb-6 shadow-2xl shadow-green-500/30"
                aria-hidden="true"
              >
                <Trophy className="w-10 h-10 sm:w-12 sm:h-12 text-white" />
              </div>
              <p className="font-display text-3xl sm:text-4xl font-bold text-green-400 mb-2">Épreuve réussie !</p>
              <p className="text-stone-200 text-base">
                Résolue en {formatTime(solvedIn)}.{' '}
                {currentRoundIndex + 1 < (rounds.length || 6) ? "Ouverture de l'épreuve suivante…" : 'Le cryptex est ouvert.'}
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {quitDialog}
    </div>
  );
}
