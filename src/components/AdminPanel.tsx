import { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Settings,
  Play,
  Pause,
  Square,
  Users,
  Edit3,
  Save,
  X,
  LogOut,
  Eye,
  EyeOff,
  Crown,
  AlertCircle,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  Plus,
  Lock,
  Lightbulb,
  Target,
  Trophy,
  Flag,
  Footprints,
  Gamepad2,
  WifiOff,
} from 'lucide-react';
import { useGameStore } from '../stores/gameStore';
import { API_BASE, jsonHeaders } from '../lib/api';
import { ConfirmDialog } from './ConfirmDialog';
import { LoadingScreen } from './LoadingScreen';

const ADMIN_REFRESH_MS = 3000;

interface RoundConfig {
  id: number;
  name: string;
  solution: string;
  difficulty: 'Facile' | 'Moyen' | 'Difficile' | 'Expert';
  question: string;
  hints?: string[];
}

interface PlayerProgress {
  username: string;
  currentRound: number;
  roundsCompleted: number;
  isFinished: boolean;
  totalTime: number;
  hasFoundCurrentRound?: boolean;
  avatar?: string;
}

interface RoundWinner {
  username: string;
  time: number;
}

interface GameState {
  id: string;
  rounds: RoundConfig[];
  isStarted: boolean;
  startedAt: string | null;
  createdAt: string;
  connectedPlayers: string[];
  leaderboard?: PlayerProgress[];
  // Mode de jeu
  gameMode: 'free' | 'controlled';
  currentRound: number;
  roundActive: boolean;
  roundWinners?: RoundWinner[];
  totalWinners?: number;
  // Indices révélés par manche
  revealedHints?: number[];
  // Nouvelles infos de partie
  isActive?: boolean;
  accessCode?: string;
  expiresAt?: string;
}


type Notice = { kind: 'success' | 'error'; text: string } | null;
type PendingConfirm = 'end' | 'stop' | 'logout' | null;

/** Échecs de synchronisation consécutifs avant d'afficher « hors ligne ». */
const SYNC_WARNING_AFTER = 2;

const titleStyle = {
  background: 'linear-gradient(180deg, #f5ede0 0%, #d4af37 100%)',
  WebkitBackgroundClip: 'text',
  WebkitTextFillColor: 'transparent',
} as const;

const card = 'bg-stone-900/70 border border-stone-700/80 rounded-xl p-4 sm:p-5';
const sectionTitle = 'font-display text-lg font-semibold flex items-center gap-2 text-amber-100';
const primaryBtn =
  'w-full flex min-h-12 items-center justify-center gap-2 px-6 rounded-xl font-display font-semibold text-base ' +
  'bg-gradient-to-b from-amber-400 to-amber-600 text-stone-950 shadow-lg shadow-amber-900/30 ' +
  'hover:from-amber-300 hover:to-amber-500 transition-colors disabled:opacity-60 disabled:cursor-not-allowed';
const secondaryBtn =
  'flex min-h-11 items-center justify-center gap-2 px-4 rounded-lg border border-stone-500 bg-stone-800 ' +
  'text-stone-100 text-sm font-display hover:bg-stone-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const dangerBtn =
  'flex min-h-11 flex-shrink-0 items-center justify-center gap-2 px-4 rounded-lg border border-red-700 bg-red-950/60 ' +
  'text-red-100 text-sm font-display hover:bg-red-900 transition-colors disabled:opacity-50';
const fieldClass =
  'w-full min-h-11 px-3 py-2 bg-stone-950 border border-stone-500 rounded-lg text-amber-50 text-base sm:text-sm ' +
  'focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400/40';

const difficultyStyle: Record<RoundConfig['difficulty'], string> = {
  Facile: 'bg-green-950 text-green-300 border-green-800',
  Moyen: 'bg-amber-950 text-amber-300 border-amber-800',
  Difficile: 'bg-orange-950 text-orange-300 border-orange-800',
  Expert: 'bg-red-950 text-red-300 border-red-800',
};

export function AdminPanel() {
  const { logout, createGame, endGame, clearGameData, adminToken, forceLogout } = useGameStore();

  const [gameState, setGameState] = useState<GameState | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState(() => Date.now());
  const [syncFailures, setSyncFailures] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [copied, setCopied] = useState(false);

  const [editingRound, setEditingRound] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<RoundConfig>>({});
  const [showSolutions, setShowSolutions] = useState(false);

  // Pour la création de partie
  const [newGameCode, setNewGameCode] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  // Le serveur est la source de vérité unique : on affiche ce qu'il renvoie
  const fetchGameState = useCallback(async () => {
    try {
      const response = await fetch(`${API_BASE}?admin=true`, { headers: jsonHeaders(adminToken) });
      if (response.status === 401) {
        // Token absent ou expiré : retour à l'écran de connexion
        forceLogout();
        return;
      }
      if (response.ok) {
        const data = await response.json();
        setGameState(data);
        setLastSyncAt(Date.now());
        setSyncFailures(0);
      } else {
        setSyncFailures((n) => n + 1);
      }
    } catch (error) {
      console.error('Failed to fetch game state:', error);
      setSyncFailures((n) => n + 1);
    } finally {
      setIsLoading(false);
    }
  }, [adminToken, forceLogout]);

  const fetchGameStateRef = useRef(fetchGameState);
  useEffect(() => {
    fetchGameStateRef.current = fetchGameState;
  }, [fetchGameState]);

  useEffect(() => {
    fetchGameStateRef.current();
    const handleVisibilityChange = () => {
      if (!document.hidden) fetchGameStateRef.current();
    };
    // Polling léger pour voir arriver les joueurs et les gagnants sans recharger
    const interval = setInterval(() => {
      if (!document.hidden) fetchGameStateRef.current();
    }, ADMIN_REFRESH_MS);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Les confirmations s'effacent seules
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.kind === 'error' ? 7000 : 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Exécute une action admin POST et signale le résultat (succès ou erreur lisible). */
  const runAction = async (
    key: string,
    action: string,
    successText: string,
    body?: Record<string, unknown>,
  ): Promise<boolean> => {
    setActionLoading(key);
    try {
      const response = await fetch(`${API_BASE}?action=${action}`, {
        method: 'POST',
        headers: jsonHeaders(adminToken),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      if (!response.ok) {
        let message = `L'action a échoué (erreur ${response.status}).`;
        try {
          const data = await response.json();
          if (data.message) message = data.message;
        } catch {
          // Corps illisible : message générique
        }
        setNotice({ kind: 'error', text: message });
        return false;
      }
      setNotice({ kind: 'success', text: successText });
      await fetchGameState();
      return true;
    } catch (error) {
      console.error(`Admin action ${action} failed:`, error);
      setNotice({ kind: 'error', text: 'Serveur injoignable. Vérifiez la connexion et réessayez.' });
      return false;
    } finally {
      setActionLoading(null);
    }
  };

  const handleEditRound = (round: RoundConfig) => {
    setEditingRound(round.id);
    setEditForm({
      name: round.name,
      solution: round.solution,
      difficulty: round.difficulty,
      question: round.question,
      hints: round.hints || ['', '', ''],
    });
  };

  const handleSaveRound = async () => {
    if (!editingRound || !editForm.solution || editForm.solution.length === 0) return;
    setActionLoading('save');
    try {
      const solution = editForm.solution.toUpperCase().replace(/[^A-Z]/g, '');
      const response = await fetch(API_BASE, {
        method: 'PUT',
        headers: jsonHeaders(adminToken),
        body: JSON.stringify({ roundId: editingRound, updates: { ...editForm, solution } }),
      });
      if (response.ok) {
        await fetchGameState();
        setNotice({ kind: 'success', text: `Manche ${editingRound} enregistrée.` });
        setEditingRound(null);
        setEditForm({});
      } else {
        setNotice({ kind: 'error', text: "La manche n'a pas pu être enregistrée." });
      }
    } catch (error) {
      console.error('Failed to save round:', error);
      setNotice({ kind: 'error', text: 'Serveur injoignable. Vos modifications ne sont pas enregistrées.' });
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelEdit = () => {
    setEditingRound(null);
    setEditForm({});
  };

  const handleCreateGame = async () => {
    if (!/^[A-Z0-9]{6}$/.test(newGameCode) || newGameCode.startsWith('ADMIN')) {
      setCreateError('Le code doit contenir exactement 6 lettres ou chiffres (et ne pas commencer par ADMIN)');
      return;
    }
    setActionLoading('create');
    setCreateError(null);
    const result = await createGame(newGameCode);
    if (result.error) {
      setCreateError(result.message || 'Erreur lors de la création');
    } else {
      setNewGameCode('');
      setNotice({ kind: 'success', text: `Partie ${newGameCode} créée. Communiquez le code aux joueurs.` });
      await fetchGameState();
    }
    setActionLoading(null);
  };

  const handleEndGame = async () => {
    setActionLoading('end');
    await endGame();
    // Reset côté client puis rechargement : plus de code d'accès → écran de création immédiat
    clearGameData();
    await fetchGameState();
    setActionLoading(null);
    setPendingConfirm(null);
    setNotice({ kind: 'success', text: 'Partie terminée. Les joueurs ont été prévenus.' });
  };

  const handleStopGame = async () => {
    const done = await runAction('stop', 'stop', 'Partie remise en attente : vous pouvez modifier les manches.');
    if (done) setPendingConfirm(null);
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice({ kind: 'error', text: 'Copie impossible : sélectionnez le code à la main.' });
    }
  };

  const noticeToast = (
    <div className="fixed inset-x-0 bottom-4 z-50 flex justify-center px-4 pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice.text}
            role={notice.kind === 'error' ? 'alert' : 'status'}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`pointer-events-auto flex max-w-md items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-2xl ${
              notice.kind === 'error'
                ? 'border-red-700 bg-red-950 text-red-50'
                : 'border-green-700 bg-green-950 text-green-50'
            }`}
          >
            {notice.kind === 'error' ? (
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="-my-2 -mr-2 ml-1 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg hover:bg-white/10"
              aria-label="Fermer le message"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  const logoutDialog = (
    <ConfirmDialog
      open={pendingConfirm === 'logout'}
      title="Se déconnecter ?"
      description="La déconnexion du gardien ferme la partie : tous les joueurs connectés seront renvoyés à l'accueil."
      confirmLabel="Se déconnecter"
      onConfirm={() => {
        setPendingConfirm(null);
        void logout();
      }}
      onCancel={() => setPendingConfirm(null)}
    />
  );

  if (isLoading && !gameState) {
    return <LoadingScreen label="Ouverture de la salle du gardien…" />;
  }

  // Écran de création si pas de partie active sur le serveur (source de vérité : accessCode)
  if (gameState && !gameState.accessCode) {
    const codeValid = /^[A-Z0-9]{6}$/.test(newGameCode) && !newGameCode.startsWith('ADMIN');
    return (
      <div className="min-h-screen min-h-[100dvh] flex items-center justify-center p-4 sm:p-6 bg-stone-texture">
        <div className="torch-glow absolute inset-0 pointer-events-none" aria-hidden="true" />

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-md">
          <div className="text-center mb-8">
            <div
              className="inline-flex w-20 h-20 rounded-full items-center justify-center mb-4"
              aria-hidden="true"
              style={{
                background: 'conic-gradient(from 0deg, #8b4513, #d4af37, #ffd700, #d4af37, #8b4513)',
                boxShadow: '0 0 30px rgba(212, 175, 55, 0.4)',
              }}
            >
              <div
                className="w-14 h-14 rounded-full flex items-center justify-center"
                style={{ background: 'radial-gradient(circle at 30% 30%, #8b4513, #3d1f08)' }}
              >
                <Crown className="w-7 h-7 text-amber-200" />
              </div>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-wide mb-2" style={titleStyle}>
              Créer une partie
            </h1>
            <p className="text-amber-200/90">Choisissez le code que les joueurs saisiront pour entrer.</p>
          </div>

          <form
            className="card-parchment p-5 sm:p-6 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void handleCreateGame();
            }}
          >
            <div>
              <label htmlFor="new-game-code" className="block text-amber-300 text-sm font-display mb-2">
                Code d'accès
              </label>
              <input
                id="new-game-code"
                type="text"
                value={newGameCode}
                onChange={(e) => {
                  setNewGameCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
                  setCreateError(null);
                }}
                placeholder="Ex: 2026NY"
                maxLength={6}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="new-game-code-help"
                aria-invalid={!!createError || undefined}
                className="input-ancient w-full text-2xl text-center tracking-[0.3em] uppercase"
                disabled={actionLoading === 'create'}
              />
              <p id="new-game-code-help" className="text-sm text-amber-300/90 mt-2 text-center">
                6 lettres ou chiffres · {newGameCode.length}/6
              </p>
            </div>

            {createError && (
              <p role="alert" className="p-3 rounded-lg bg-red-950/70 border border-red-700 text-red-100 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                {createError}
              </p>
            )}

            <button type="submit" disabled={!codeValid || actionLoading === 'create'} className={primaryBtn}>
              {actionLoading === 'create' ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-5 h-5" aria-hidden="true" />
              )}
              Créer la partie
            </button>

            <p className="pt-4 border-t border-amber-900/40 text-sm text-stone-300 text-center">
              La partie reste ouverte <strong className="text-amber-300">48 heures</strong>. Vous pourrez la terminer à tout
              moment.
            </p>
          </form>

          <button
            onClick={() => setPendingConfirm('logout')}
            className="mt-6 mx-auto flex min-h-11 items-center gap-2 px-4 text-stone-300 hover:text-red-300 transition-colors text-sm"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Se déconnecter
          </button>
        </motion.div>
        {logoutDialog}
        {noticeToast}
      </div>
    );
  }

  if (!gameState) {
    return <LoadingScreen label="Ouverture de la salle du gardien…" />;
  }

  const playerCount = gameState.connectedPlayers.length;
  const isControlled = gameState.gameMode === 'controlled';
  const hoursLeft = gameState.expiresAt
    ? Math.max(0, Math.floor((new Date(gameState.expiresAt).getTime() - lastSyncAt) / 3600000))
    : null;
  const isOffline = syncFailures >= SYNC_WARNING_AFTER;
  const status = !gameState.isStarted
    ? { label: 'En attente des joueurs', className: 'bg-amber-950 text-amber-200 border-amber-700', dot: 'bg-amber-400' }
    : { label: 'Partie en cours', className: 'bg-green-950 text-green-200 border-green-700', dot: 'bg-green-400' };
  const leaderboard = gameState.leaderboard ?? [];
  const winners = new Set((gameState.roundWinners ?? []).map((w) => w.username));

  // Contrôle des manches (mode contrôlé)
  const roundIndex = gameState.currentRound - 1;
  const currentRoundData = gameState.rounds[roundIndex];
  const hintsRevealed = gameState.revealedHints?.[roundIndex] || 0;
  const totalHints = currentRoundData?.hints?.filter((h) => h.trim()).length || 0;

  return (
    <div className="min-h-screen min-h-[100dvh] bg-stone-texture text-amber-100">
      <div className="torch-glow fixed inset-0 pointer-events-none" aria-hidden="true" />

      <header className="sticky top-0 z-20 border-b border-amber-900/40 px-3 py-2 sm:p-4 backdrop-blur-sm" style={{ background: 'rgba(15, 13, 10, 0.92)' }}>
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="hidden sm:flex w-11 h-11 flex-shrink-0 rounded-full items-center justify-center"
              aria-hidden="true"
              style={{ background: 'conic-gradient(from 0deg, #8b4513, #d4af37, #ffd700, #d4af37, #8b4513)' }}
            >
              <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: 'radial-gradient(circle at 30% 30%, #8b4513, #3d1f08)' }}>
                <Crown className="w-4 h-4 text-amber-200" />
              </div>
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold tracking-wide truncate" style={titleStyle}>
                Salle du Gardien
              </h1>
              <p className={`flex items-center gap-1.5 text-xs sm:text-sm ${isOffline ? 'text-red-300' : 'text-stone-300'}`} role="status">
                {isOffline ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5" aria-hidden="true" /> Hors ligne, nouvelle tentative…
                  </>
                ) : (
                  <>
                    <span className="w-2 h-2 rounded-full bg-green-400" aria-hidden="true" /> Synchronisé automatiquement
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => void fetchGameState()}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-stone-600 bg-stone-900/80 text-stone-200 hover:text-amber-300 hover:border-amber-700 transition-colors"
              aria-label="Rafraîchir maintenant"
              title="Rafraîchir maintenant"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              onClick={() => setPendingConfirm('logout')}
              className="flex h-11 items-center gap-2 px-3 sm:px-4 rounded-lg border border-stone-600 bg-stone-900/80 text-stone-200 hover:text-red-300 hover:border-red-700 transition-colors font-display text-sm"
              aria-label="Se déconnecter"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline" aria-hidden="true">
                Se déconnecter
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative max-w-4xl mx-auto p-3 sm:p-4 space-y-4 sm:space-y-5 pb-24">
        {/* Partie : code, état et action principale */}
        <section className={card} aria-labelledby="game-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 id="game-heading" className={sectionTitle}>
              <Settings className="w-5 h-5 text-amber-400" aria-hidden="true" />
              Partie
            </h2>
            <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-sm border ${status.className}`}>
              <span className={`w-2 h-2 rounded-full ${status.dot}`} aria-hidden="true" />
              {status.label}
            </span>
          </div>

          <div className="mb-4 p-3 sm:p-4 rounded-lg border border-amber-700/60 bg-amber-950/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm text-amber-300">Code à donner aux joueurs</p>
              <p className="font-display text-3xl font-bold text-amber-100 tracking-[0.25em]" aria-label={`Code ${gameState.accessCode?.split('').join(' ')}`}>
                {gameState.accessCode}
              </p>
              {hoursLeft !== null && <p className="text-sm text-stone-300 mt-1">Expire dans {hoursLeft} h</p>}
            </div>
            <button onClick={() => void handleCopyCode(gameState.accessCode ?? '')} className={secondaryBtn}>
              {copied ? <Check className="w-4 h-4 text-green-300" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
              {copied ? 'Copié' : 'Copier le code'}
            </button>
          </div>

          <dl className="grid grid-cols-3 gap-2 sm:gap-3 mb-4">
            <div className="bg-stone-800/70 rounded-lg p-3 text-center">
              <dd className="text-2xl font-bold text-amber-300">{playerCount}</dd>
              <dt className="text-sm text-stone-300">{playerCount > 1 ? 'Joueurs' : 'Joueur'}</dt>
            </div>
            <div className="bg-stone-800/70 rounded-lg p-3 text-center">
              <dd className="text-2xl font-bold text-amber-300">{isControlled ? `${gameState.currentRound}/6` : '6'}</dd>
              <dt className="text-sm text-stone-300">{isControlled ? 'Manche' : 'Manches'}</dt>
            </div>
            <div className="bg-stone-800/70 rounded-lg p-3 text-center">
              <dd className="text-2xl font-bold text-amber-300 tabular-nums">
                {gameState.startedAt
                  ? new Date(gameState.startedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                  : '–'}
              </dd>
              <dt className="text-sm text-stone-300">Lancée à</dt>
            </div>
          </dl>

          <fieldset className="mb-4" disabled={gameState.isStarted || actionLoading === 'mode'}>
            <legend className="text-sm text-amber-300 mb-2">Mode de jeu</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { mode: 'free', label: 'Mode libre', Icon: Footprints, help: 'Chaque joueur avance à son rythme' },
                  { mode: 'controlled', label: 'Mode contrôlé', Icon: Gamepad2, help: 'Vous ouvrez chaque manche pour tous' },
                ] as const
              ).map(({ mode, label, Icon, help }) => {
                const active = gameState.gameMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      if (!active) void runAction('mode', 'set-mode', `${label} activé.`, { mode });
                    }}
                    className={`flex min-h-14 flex-col items-start justify-center gap-0.5 px-3 py-2 rounded-lg border text-left transition-colors disabled:cursor-not-allowed ${
                      active
                        ? 'bg-amber-500 border-amber-300 text-stone-950'
                        : 'bg-stone-800 border-stone-600 text-stone-100 hover:bg-stone-700 disabled:opacity-60'
                    }`}
                  >
                    <span className="flex items-center gap-2 font-display font-semibold text-sm">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                      {label}
                    </span>
                    <span className={`text-xs ${active ? 'text-stone-900' : 'text-stone-300'}`}>{help}</span>
                  </button>
                );
              })}
            </div>
            {gameState.isStarted && (
              <p className="text-sm text-stone-300 mt-2 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                Le mode se choisit avant le lancement de la partie.
              </p>
            )}
          </fieldset>

          {!gameState.isStarted ? (
            <div>
              <button
                onClick={() => void runAction('start', 'start', 'Partie lancée !')}
                disabled={actionLoading === 'start'}
                className={primaryBtn}
              >
                {actionLoading === 'start' ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="w-5 h-5" aria-hidden="true" />
                )}
                Lancer la partie
              </button>
              <p className="text-sm text-stone-300 mt-2 text-center">
                {playerCount === 0
                  ? "Aucun joueur pour l'instant : attendez qu'ils saisissent le code."
                  : `${playerCount} joueur${playerCount > 1 ? 's' : ''} prêt${playerCount > 1 ? 's' : ''} en salle d'attente.`}
              </p>
            </div>
          ) : (
            !isControlled && (
              <p className="flex items-center gap-2 text-sm text-green-200 bg-green-950/50 border border-green-800 rounded-lg px-3 py-2">
                <Play className="w-4 h-4" aria-hidden="true" />
                Partie en cours : chaque joueur résout les énigmes à son rythme.
              </p>
            )
          )}
        </section>

        {/* Contrôle des manches (mode contrôlé) */}
        {gameState.isStarted && isControlled && (
          <section className={`${card} border-amber-700/70`} aria-labelledby="rounds-control-heading">
            <div className="flex items-center justify-between mb-3 gap-3">
              <h2 id="rounds-control-heading" className={sectionTitle}>
                <Target className="w-5 h-5 text-amber-400" aria-hidden="true" />
                Contrôle des manches
              </h2>
              <span className="text-sm text-amber-300">Manche {gameState.currentRound}/6</span>
            </div>

            {gameState.currentRound === 0 ? (
              <button onClick={() => void runAction('launch', 'launch-round', 'Manche 1 ouverte.')} disabled={actionLoading === 'launch'} className={primaryBtn}>
                {actionLoading === 'launch' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
                Lancer la manche 1
              </button>
            ) : gameState.roundActive ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 text-green-300">
                    <span className="w-2 h-2 rounded-full bg-green-400" aria-hidden="true" />
                    Manche {gameState.currentRound} en cours{currentRoundData ? ` : ${currentRoundData.name}` : ''}
                  </span>
                  <span className="text-amber-200">
                    {gameState.totalWinners || 0}/{playerCount} ont trouvé
                  </span>
                </div>

                <div className="bg-stone-950/50 border border-amber-800/50 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="flex items-center gap-1.5 text-sm text-amber-300 font-semibold">
                      <Lightbulb className="w-4 h-4" aria-hidden="true" />
                      Indices
                    </span>
                    <span className="text-sm text-stone-300">
                      {hintsRevealed}/{totalHints} révélé{hintsRevealed > 1 ? 's' : ''}
                    </span>
                  </div>
                  {hintsRevealed > 0 && (
                    <ol className="space-y-1 mb-2">
                      {currentRoundData?.hints?.slice(0, hintsRevealed).map((hint, i) => (
                        <li key={i} className="text-sm text-amber-100 bg-stone-800/70 px-2 py-1 rounded">
                          {i + 1}. {hint}
                        </li>
                      ))}
                    </ol>
                  )}
                  {hintsRevealed < totalHints ? (
                    <button
                      onClick={() =>
                        void runAction(`hint-${gameState.currentRound}`, 'reveal-hint', `Indice ${hintsRevealed + 1} envoyé aux joueurs.`, {
                          roundId: gameState.currentRound,
                        })
                      }
                      disabled={actionLoading === `hint-${gameState.currentRound}`}
                      className={`${secondaryBtn} w-full border-amber-600 bg-amber-900/50 text-amber-50 hover:bg-amber-800/70`}
                    >
                      {actionLoading === `hint-${gameState.currentRound}` ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Lightbulb className="w-4 h-4" aria-hidden="true" />
                      )}
                      Révéler l'indice {hintsRevealed + 1}
                    </button>
                  ) : (
                    totalHints > 0 && <p className="text-sm text-stone-300 text-center">Tous les indices ont été révélés.</p>
                  )}
                </div>

                {gameState.roundWinners && gameState.roundWinners.length > 0 && (
                  <div className="bg-stone-800/60 rounded-lg p-3">
                    <p className="text-sm text-stone-300 mb-2">Ont trouvé :</p>
                    <ol className="flex flex-wrap gap-1.5">
                      {gameState.roundWinners.map((w, i) => (
                        <li key={w.username} className="text-sm px-2 py-0.5 rounded bg-green-950 border border-green-800 text-green-200">
                          {i + 1}. {w.username} ({w.time} s)
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <button
                  onClick={() => void runAction('endRound', 'end-round', `Manche ${gameState.currentRound} terminée.`)}
                  disabled={actionLoading === 'endRound'}
                  className={`${secondaryBtn} w-full`}
                >
                  {actionLoading === 'endRound' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Square className="w-4 h-4" aria-hidden="true" />}
                  Clore la manche {gameState.currentRound}
                </button>
              </div>
            ) : gameState.currentRound < 6 ? (
              <div className="space-y-3">
                <p className="text-sm text-stone-200">
                  Manche {gameState.currentRound} close : {gameState.totalWinners || 0} joueur(s) ont trouvé.
                </p>
                <button
                  onClick={() => void runAction('launch', 'launch-round', `Manche ${gameState.currentRound + 1} ouverte.`)}
                  disabled={actionLoading === 'launch'}
                  className={primaryBtn}
                >
                  {actionLoading === 'launch' ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Play className="w-5 h-5" aria-hidden="true" />}
                  Lancer la manche {gameState.currentRound + 1}
                </button>
              </div>
            ) : (
              <p className="flex items-center justify-center gap-2 py-4 text-green-300 font-semibold">
                <Trophy className="w-5 h-5" aria-hidden="true" />
                Toutes les manches sont terminées.
              </p>
            )}
          </section>
        )}

        {/* Joueurs */}
        <section className={card} aria-labelledby="players-heading">
          <h2 id="players-heading" className={`${sectionTitle} mb-4`}>
            <Users className="w-5 h-5 text-amber-400" aria-hidden="true" />
            Joueurs ({playerCount})
          </h2>

          {playerCount === 0 ? (
            <p className="text-stone-300 text-sm">
              Personne pour l'instant. Les joueurs apparaissent ici dès qu'ils saisissent le code{' '}
              <strong className="text-amber-200">{gameState.accessCode}</strong>.
            </p>
          ) : leaderboard.length > 0 ? (
            <ol className="space-y-2">
              {leaderboard.map((player, index) => (
                <li
                  key={player.username}
                  className={`flex flex-wrap items-center justify-between gap-3 px-3 py-2 rounded-lg border ${
                    player.isFinished ? 'bg-green-950/50 border-green-800' : 'bg-stone-800/60 border-stone-700'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 text-base font-bold text-amber-300 tabular-nums">{index + 1}.</span>
                    {player.avatar ? (
                      <img src={player.avatar} alt="" className="w-8 h-8 rounded-full object-cover border border-amber-600" />
                    ) : (
                      <span className="w-8 h-8 flex-shrink-0 rounded-full bg-stone-700 flex items-center justify-center text-amber-300 text-sm font-bold" aria-hidden="true">
                        {player.username.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="text-amber-50 truncate">{player.username}</span>
                    {player.isFinished && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-green-800 text-green-50">Terminé</span>
                    )}
                    {isControlled && gameState.roundActive && winners.has(player.username) && !player.isFinished && (
                      <span className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-green-900 text-green-100">
                        <Check className="w-3 h-3" aria-hidden="true" /> Trouvé
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 ml-auto">
                    <span className="text-sm text-stone-200 tabular-nums">
                      {player.roundsCompleted}/6 énigme{player.roundsCompleted > 1 ? 's' : ''}
                    </span>
                    <div
                      className="w-20 h-2 bg-stone-700 rounded-full overflow-hidden"
                      role="progressbar"
                      aria-label={`Progression de ${player.username}`}
                      aria-valuemin={0}
                      aria-valuemax={6}
                      aria-valuenow={player.roundsCompleted}
                    >
                      <div
                        className={`h-full transition-all ${player.isFinished ? 'bg-green-500' : 'bg-amber-400'}`}
                        style={{ width: `${(player.roundsCompleted / 6) * 100}%` }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {gameState.connectedPlayers.map((player) => (
                <li key={player} className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-stone-800 border border-stone-600">
                  <span className="w-2 h-2 rounded-full bg-green-400" aria-hidden="true" />
                  <span className="text-sm text-amber-100">{player}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Configuration des manches */}
        <section className={card} aria-labelledby="config-heading">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 id="config-heading" className={sectionTitle}>
              <Edit3 className="w-5 h-5 text-amber-400" aria-hidden="true" />
              Énigmes
            </h2>
            <button onClick={() => setShowSolutions(!showSolutions)} aria-pressed={showSolutions} className={secondaryBtn}>
              {showSolutions ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              {showSolutions ? 'Masquer les solutions' : 'Voir les solutions'}
            </button>
          </div>

          {gameState.isStarted && (
            <p className="mb-3 flex items-center gap-2 text-sm text-amber-200 bg-amber-950/40 border border-amber-800/60 rounded-lg px-3 py-2">
              <Lock className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              Modification verrouillée pendant la partie. Mettez la partie en attente (en bas de page) pour éditer.
            </p>
          )}

          <ol className="space-y-3">
            {gameState.rounds.map((round) => (
              <li key={round.id} className="bg-stone-800/60 border border-stone-700 rounded-lg p-3 sm:p-4">
                {editingRound === round.id ? (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSaveRound();
                    }}
                    aria-label={`Modifier la manche ${round.id}`}
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={`round-name-${round.id}`} className="text-sm text-stone-200 mb-1 block">
                          Nom de la manche
                        </label>
                        <input
                          id={`round-name-${round.id}`}
                          type="text"
                          value={editForm.name || ''}
                          onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                          className={fieldClass}
                        />
                      </div>
                      <div>
                        <label htmlFor={`round-solution-${round.id}`} className="text-sm text-stone-200 mb-1 block">
                          Solution
                        </label>
                        <input
                          id={`round-solution-${round.id}`}
                          type="text"
                          value={editForm.solution || ''}
                          onChange={(e) =>
                            setEditForm({ ...editForm, solution: e.target.value.toUpperCase().replace(/[^A-Z]/g, '') })
                          }
                          placeholder="Ex: AURORE"
                          aria-describedby={`round-solution-help-${round.id}`}
                          className={`${fieldClass} font-mono tracking-wider`}
                        />
                        <p id={`round-solution-help-${round.id}`} className="text-sm text-stone-300 mt-1">
                          Lettres A à Z uniquement · {editForm.solution?.length || 0} lettre
                          {(editForm.solution?.length || 0) > 1 ? 's' : ''} = autant de roues
                        </p>
                      </div>
                    </div>
                    <div>
                      <label htmlFor={`round-difficulty-${round.id}`} className="text-sm text-stone-200 mb-1 block">
                        Difficulté
                      </label>
                      <select
                        id={`round-difficulty-${round.id}`}
                        value={editForm.difficulty || 'Moyen'}
                        onChange={(e) => setEditForm({ ...editForm, difficulty: e.target.value as RoundConfig['difficulty'] })}
                        className={fieldClass}
                      >
                        <option value="Facile">Facile</option>
                        <option value="Moyen">Moyen</option>
                        <option value="Difficile">Difficile</option>
                        <option value="Expert">Expert</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor={`round-question-${round.id}`} className="text-sm text-stone-200 mb-1 block">
                        Énoncé
                      </label>
                      <textarea
                        id={`round-question-${round.id}`}
                        value={editForm.question || ''}
                        onChange={(e) => setEditForm({ ...editForm, question: e.target.value })}
                        rows={2}
                        placeholder="L'énigme que les joueurs doivent résoudre…"
                        className={`${fieldClass} resize-y`}
                      />
                    </div>

                    <fieldset className="pt-3 border-t border-stone-700">
                      <legend className="text-sm text-amber-300 mb-2 font-semibold flex items-center gap-1.5">
                        <Lightbulb className="w-4 h-4" aria-hidden="true" />
                        Indices (jusqu'à 3, révélés dans l'ordre)
                      </legend>
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="flex items-center gap-2 mb-2">
                          <label htmlFor={`round-hint-${round.id}-${i}`} className="text-sm text-stone-300 w-5">
                            {i + 1}.
                          </label>
                          <input
                            id={`round-hint-${round.id}-${i}`}
                            type="text"
                            value={(editForm.hints as string[])?.[i] || ''}
                            onChange={(e) => {
                              const newHints = [...((editForm.hints as string[]) || ['', '', ''])];
                              newHints[i] = e.target.value;
                              setEditForm({ ...editForm, hints: newHints });
                            }}
                            placeholder={`Indice ${i + 1}…`}
                            className={fieldClass}
                          />
                        </div>
                      ))}
                    </fieldset>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="submit"
                        disabled={actionLoading === 'save' || !editForm.solution}
                        className="flex min-h-11 items-center gap-2 px-4 rounded-lg bg-green-700 text-white text-sm font-display hover:bg-green-600 transition-colors disabled:opacity-50"
                      >
                        {actionLoading === 'save' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Save className="w-4 h-4" aria-hidden="true" />}
                        Enregistrer
                      </button>
                      <button type="button" onClick={handleCancelEdit} className={secondaryBtn}>
                        <X className="w-4 h-4" aria-hidden="true" />
                        Annuler
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm text-stone-300">Manche {round.id}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full border ${difficultyStyle[round.difficulty]}`}>
                          {round.difficulty}
                        </span>
                      </div>
                      <h3 className="font-display text-amber-50 font-semibold">{round.name}</h3>
                      {round.question && <p className="text-sm text-stone-300 mt-1 line-clamp-2">{round.question}</p>}
                      {showSolutions && (
                        <p className="mt-2 text-sm text-stone-300">
                          Solution : <span className="font-mono text-amber-300 tracking-wider">{round.solution}</span>
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => handleEditRound(round)}
                      disabled={gameState.isStarted}
                      aria-label={`Modifier la manche ${round.id} : ${round.name}`}
                      title={gameState.isStarted ? 'Verrouillé pendant la partie' : 'Modifier'}
                      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-lg text-stone-200 hover:text-amber-300 hover:bg-stone-700 transition-colors disabled:text-stone-500 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                    >
                      <Edit3 className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>

        {/* Actions sensibles, à l'écart des actions courantes */}
        <section className="rounded-xl border border-red-900/70 bg-red-950/20 p-4 sm:p-5" aria-labelledby="danger-heading">
          <h2 id="danger-heading" className="font-display text-lg font-semibold flex items-center gap-2 text-red-200 mb-3">
            <AlertCircle className="w-5 h-5" aria-hidden="true" />
            Actions sensibles
          </h2>
          <div className="divide-y divide-red-900/50">
            {gameState.isStarted && (
              <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
                <div className="max-w-md">
                  <p className="text-sm text-stone-100 font-medium">Mettre la partie en attente</p>
                  <p className="text-sm text-stone-300">Débloque la modification des énigmes et du mode, avant de relancer.</p>
                </div>
                <button onClick={() => setPendingConfirm('stop')} className={secondaryBtn}>
                  <Pause className="w-4 h-4" aria-hidden="true" />
                  Mettre en attente
                </button>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="max-w-md">
                <p className="text-sm text-stone-100 font-medium">Terminer la partie</p>
                <p className="text-sm text-stone-300">
                  Supprime le code, les joueurs et leur progression. Les énigmes reviennent aux valeurs par défaut.
                </p>
              </div>
              <button onClick={() => setPendingConfirm('end')} className={dangerBtn}>
                <Flag className="w-4 h-4" aria-hidden="true" />
                Terminer la partie
              </button>
            </div>
          </div>
        </section>
      </main>

      <ConfirmDialog
        open={pendingConfirm === 'end'}
        title="Terminer la partie ?"
        description={`${
          playerCount === 0
            ? 'Aucun joueur connecté.'
            : playerCount === 1
              ? 'Le joueur connecté verra « Partie terminée ».'
              : `Les ${playerCount} joueurs verront « Partie terminée ».`
        } Le code ${gameState.accessCode} ne fonctionnera plus. Cette action est définitive.`}
        confirmLabel="Terminer définitivement"
        isPending={actionLoading === 'end'}
        onConfirm={() => void handleEndGame()}
        onCancel={() => setPendingConfirm(null)}
      />
      <ConfirmDialog
        open={pendingConfirm === 'stop'}
        title="Mettre la partie en attente ?"
        description="La partie repasse en attente pour que vous puissiez modifier les énigmes. Vous pourrez la relancer ensuite."
        confirmLabel="Mettre en attente"
        tone="neutral"
        isPending={actionLoading === 'stop'}
        onConfirm={() => void handleStopGame()}
        onCancel={() => setPendingConfirm(null)}
      />
      {logoutDialog}
      {noticeToast}
    </div>
  );
}
