// Routage HTTP de /api/game, indépendant du runtime (Vercel function ou Express en dev/tests).
import type { Database } from '../db/client.js';
import {
  ADMIN_USERNAME,
  generateAdminToken,
  getAdminFromHeader,
  isAdminUsername,
  setAdminPassword,
  verifyAdminPassword,
} from '../auth.js';
import {
  MAX_HINTS,
  ROUND_COUNT,
  createDefaultGameState,
  createNewGame,
  createPlayer,
  emptyFlags,
  emptyNumbers,
  getLeaderboard,
  getPlayersForAPI,
  getRoundWinners,
  isExpired,
  isJoinable,
  isValidRoundId,
  parseRoundId,
  sanitizeRoundUpdates,
  toPublicRounds,
} from './logic.js';
import { GameStore } from './store.js';

export interface ApiRequest {
  method?: string;
  url?: string;
  query: Record<string, unknown>;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
}

export interface ApiResponse {
  status(code: number): ApiResponse;
  json(body: unknown): unknown;
  setHeader(name: string, value: string | string[]): unknown;
  end(): unknown;
}

interface Result {
  status: number;
  body: unknown;
}

type Body = Record<string, unknown>;

const ok = (body: unknown): Result => ({ status: 200, body });
const fail = (status: number, error: string, extra: Body = {}): Result => ({ status, body: { error, ...extra } });

const MAX_USERNAME_LENGTH = 50;
const GAME_CODE_PATTERN = /^[A-Z0-9]{6}$/;

const ADMIN_ACTIONS = new Set([
  'set-mode',
  'start',
  'launch-round',
  'end-round',
  'reveal-hint',
  'stop',
  'reset',
  'admin-change-password',
  'admin-logout',
  'create-game',
  'end-game',
]);

function parseBody(body: unknown): Body {
  if (typeof body === 'string') {
    try {
      const parsed: unknown = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? (parsed as Body) : {};
    } catch {
      return {};
    }
  }
  return body && typeof body === 'object' ? (body as Body) : {};
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function firstQuery(value: unknown): string | undefined {
  return Array.isArray(value) ? str(value[0]) : str(value);
}

function header(req: ApiRequest, name: string): string | undefined {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}

function readUsername(value: unknown): string | null {
  const username = str(value)?.trim();
  if (!username || username.length > MAX_USERNAME_LENGTH) return null;
  return username;
}

// ============================================
// GET
// ============================================
async function handleGet(req: ApiRequest, store: GameStore): Promise<Result> {
  const [gameState, players] = await Promise.all([store.getGameState(), store.listPlayers()]);
  const path = (req.url ?? '').split('?')[0];

  if (path.includes('/player/')) {
    const username = decodeURIComponent(path.split('/player/')[1] ?? '');
    const player = players.find((p) => p.username === username);
    if (!player) return fail(404, 'Player not found');
    return ok({
      username: player.username,
      currentRound: gameState.gameMode === 'controlled' ? gameState.currentRound : player.currentRound,
      roundsCompleted: player.roundsCompleted,
      isFinished: player.isFinished,
      hasFoundCurrentRound: player.hasFoundCurrentRound,
      gameMode: gameState.gameMode,
      roundActive: gameState.roundActive,
    });
  }

  if (path.includes('/leaderboard')) {
    return ok({
      leaderboard: getLeaderboard(players),
      gameStarted: gameState.isStarted,
      gameMode: gameState.gameMode,
      currentRound: gameState.currentRound,
      totalPlayers: players.length,
    });
  }

  const response: Body = {
    id: gameState.id,
    isStarted: gameState.isStarted,
    startedAt: gameState.startedAt,
    createdAt: gameState.createdAt,
    gameMode: gameState.gameMode,
    currentRound: gameState.currentRound,
    roundActive: gameState.roundActive,
    connectedPlayers: players.map((p) => p.username),
    playerCount: players.length,
    players: getPlayersForAPI(players, gameState),
    resetAt: gameState.resetAt,
    isActive: gameState.isActive,
    accessCode: gameState.accessCode,
    expiresAt: gameState.expiresAt,
    adminCreatedAt: gameState.adminCreatedAt,
    revealedHints: gameState.revealedHints,
  };

  if (firstQuery(req.query.admin) === 'true') {
    // Vue admin : contient les solutions, donc réservée au porteur d'un token admin.
    if (!getAdminFromHeader(header(req, 'authorization'))) return fail(401, 'Unauthorized');
    return ok({
      ...response,
      rounds: gameState.rounds,
      leaderboard: getLeaderboard(players),
      roundWinners: getRoundWinners(players, gameState),
      totalWinners: gameState.roundWinners.length,
    });
  }

  return ok({ ...response, rounds: toPublicRounds(gameState) });
}

// ============================================
// POST
// ============================================
type Action = (ctx: { body: Body; req: ApiRequest; store: GameStore; db: Database }) => Promise<Result>;

const actions: Record<string, Action> = {
  async 'set-mode'({ body, store }) {
    const mode = body.mode;
    if (mode !== 'free' && mode !== 'controlled') return fail(400, 'Invalid mode');
    // Repart de zéro pour éviter de lancer une manche inattendue.
    await store.updateGameState({
      gameMode: mode,
      currentRound: 0,
      roundActive: false,
      roundWinners: [],
      revealedHints: emptyNumbers(),
    });
    await store.updateAllPlayers({
      currentRound: 0,
      roundStartTime: null,
      hasFoundCurrentRound: false,
      roundsCompleted: emptyFlags(),
    });
    return ok({ success: true, gameMode: mode });
  },

  async start({ store }) {
    const gameState = await store.getGameState();
    if (gameState.isStarted) return fail(400, 'Game already started');
    if (gameState.gameMode === 'free') {
      await store.updateAllPlayers({ roundStartTime: Date.now(), currentRound: 0 });
    }
    const game = await store.updateGameState({
      isStarted: true,
      startedAt: new Date().toISOString(),
      ...(gameState.gameMode === 'controlled' ? { currentRound: 0, roundActive: false, roundWinners: [] } : {}),
    });
    return ok({ success: true, game });
  },

  async 'launch-round'({ store }) {
    const gameState = await store.getGameState();
    if (gameState.gameMode !== 'controlled') return fail(400, 'Only available in controlled mode');
    if (!gameState.isStarted) return fail(400, 'Game not started');
    const nextRound = gameState.currentRound + 1;
    if (nextRound > ROUND_COUNT) return fail(400, 'All rounds completed');

    await store.updateAllPlayers({ hasFoundCurrentRound: false, roundStartTime: Date.now() });
    await store.updateGameState({ currentRound: nextRound, roundActive: true, roundWinners: [] });
    return ok({ success: true, currentRound: nextRound, roundActive: true });
  },

  async 'end-round'({ store }) {
    const gameState = await store.getGameState();
    if (gameState.gameMode !== 'controlled') return fail(400, 'Only available in controlled mode');
    if (gameState.currentRound >= ROUND_COUNT) {
      await store.finishPlayersWithAllRounds(new Date());
    }
    const updated = await store.updateGameState({ roundActive: false });
    const players = await store.listPlayers();
    return ok({ success: true, roundActive: false, winners: getRoundWinners(players, updated) });
  },

  async 'reveal-hint'({ body, store }) {
    const roundId = parseRoundId(body.roundId);
    if (roundId === null) return fail(400, 'roundId required');
    if (!isValidRoundId(roundId)) return fail(400, 'Invalid round');

    const gameState = await store.getGameState();
    const roundIndex = roundId - 1;
    const round = gameState.rounds[roundIndex];
    const currentHints = gameState.revealedHints[roundIndex] ?? 0;
    if (!round || currentHints >= MAX_HINTS || round.hints.length <= currentHints) {
      return fail(400, 'No more hints available');
    }
    const revealedHints = [...gameState.revealedHints];
    revealedHints[roundIndex] = currentHints + 1;
    await store.updateGameState({ revealedHints });
    return ok({ success: true, roundId, hintsRevealed: currentHints + 1, hint: round.hints[currentHints] });
  },

  async stop({ store }) {
    const game = await store.updateGameState({ isStarted: false, roundActive: false });
    return ok({ success: true, game });
  },

  async reset({ store }) {
    const resetAt = new Date().toISOString();
    const game = await store.replaceGame({ ...createDefaultGameState(), resetAt });
    return ok({ success: true, game, resetAt });
  },

  async 'admin-auth'({ body, store, db }) {
    const username = str(body.username);
    const password = str(body.password);
    if (!username || !password) {
      return fail(400, 'Credentials required', { message: "Nom d'utilisateur et mot de passe requis" });
    }
    if (!isAdminUsername(username)) {
      return fail(401, 'Invalid credentials', { message: 'Identifiants invalides' });
    }
    if (!(await verifyAdminPassword(db, password))) {
      return fail(401, 'Invalid credentials', { message: 'Mot de passe incorrect' });
    }
    const token = generateAdminToken(ADMIN_USERNAME);
    await store.updateGameState({
      adminSessionId: `jwt_${Date.now()}`,
      adminConnectedAt: new Date().toISOString(),
    });
    return ok({ success: true, token, message: 'Connexion réussie', expiresIn: '24h' });
  },

  async 'admin-verify'({ req }) {
    const admin = getAdminFromHeader(header(req, 'authorization'));
    if (!admin) return fail(401, 'Invalid token', { message: 'Token invalide ou expiré' });
    return ok({ success: true, admin: { username: admin.username } });
  },

  async 'admin-change-password'({ body, db }) {
    const currentPassword = str(body.currentPassword);
    const newPassword = str(body.newPassword);
    if (!currentPassword || !newPassword || newPassword.length < 4) {
      return fail(400, 'currentPassword and newPassword (min 4 chars) required');
    }
    if (!(await verifyAdminPassword(db, currentPassword))) {
      return fail(401, 'Wrong password', { message: 'Mot de passe actuel incorrect' });
    }
    await setAdminPassword(db, newPassword);
    return ok({ success: true, message: 'Mot de passe modifié avec succès' });
  },

  async 'admin-logout'({ store }) {
    const resetAt = new Date().toISOString();
    await store.deleteAllPlayers();
    await store.updateGameState({
      isActive: false,
      isStarted: false,
      adminSessionId: null,
      adminConnectedAt: null,
      resetAt,
    });
    return ok({ success: true, message: 'Admin déconnecté, tous les joueurs ont été déconnectés', resetAt });
  },

  async 'create-game'({ body, store }) {
    // Les joueurs saisissent le code sur 6 cases ; un code commençant par ADMIN ouvre l'accès admin.
    const code = str(body.code)?.trim().toUpperCase();
    if (!code || !GAME_CODE_PATTERN.test(code) || code.startsWith('ADMIN')) {
      return fail(400, 'Invalid code', {
        message: 'Le code doit contenir exactement 6 lettres ou chiffres (et ne pas commencer par ADMIN)',
      });
    }
    const game = await store.replaceGame(createNewGame(code, str(body.adminSessionId) ?? null));
    return ok({
      success: true,
      game: { id: game.id, accessCode: game.accessCode, isActive: game.isActive, expiresAt: game.expiresAt },
    });
  },

  async 'validate-code'({ body, store }) {
    const code = str(body.code);
    if (!code) return fail(400, 'Code required');
    const gameState = await store.getGameState();
    if (!isJoinable(gameState)) {
      return fail(404, 'No active game', { message: "Aucune partie active. L'admin doit d'abord créer une partie." });
    }
    if (isExpired(gameState)) return fail(410, 'Game expired', { message: 'Cette partie a expiré (48h).' });
    if (code.trim().toUpperCase() !== gameState.accessCode) {
      return fail(401, 'Invalid code', { message: 'Code invalide' });
    }
    return ok({ success: true, gameId: gameState.id });
  },

  async reconnect({ body, store }) {
    const username = readUsername(body.username);
    if (!username) return fail(400, 'Username required');
    const gameState = await store.getGameState();
    let player = await store.getPlayer(username);
    if (!player) {
      if (!isJoinable(gameState)) return fail(404, 'Player not found', { reconnect: false });
      // Joueur inconnu (ex. après un reset de sa ligne) : on le recrée.
      player = await store.upsertPlayer(createPlayer(username));
    }
    return ok({
      success: true,
      reconnect: true,
      player: {
        username: player.username,
        avatar: player.avatar,
        currentRound: player.currentRound,
        isFinished: player.isFinished,
      },
      game: {
        id: gameState.id,
        isStarted: gameState.isStarted,
        gameMode: gameState.gameMode,
        accessCode: gameState.accessCode,
      },
    });
  },

  async 'end-game'({ store }) {
    // Terminer = supprimer la partie : plus de code d'accès (l'admin revient à l'écran de création)
    // et plus de joueurs ; le polling joueur détecte la disparition de la partie.
    const resetAt = new Date().toISOString();
    await store.replaceGame({ ...createDefaultGameState(), resetAt });
    return ok({ success: true, message: 'Partie terminée', resetAt });
  },

  async join({ body, store }) {
    const username = readUsername(body.username);
    if (!username) return fail(400, 'Username required');
    const avatar = str(body.avatar) || undefined;

    const gameState = await store.getGameState();
    if (!isJoinable(gameState)) {
      return fail(404, 'No active game', { message: "Aucune partie active. L'admin doit d'abord créer une partie." });
    }
    if (isExpired(gameState)) return fail(410, 'Game expired', { message: 'Cette partie a expiré.' });

    const existing = await store.getPlayer(username);
    if (gameState.isStarted && !existing) {
      return fail(403, 'Game already started', {
        message: "La partie a déjà commencé. Demandez à l'admin de reset pour une nouvelle partie.",
      });
    }

    const player = await store.upsertPlayer(existing ? { ...existing, avatar } : createPlayer(username, avatar));
    const players = await store.listPlayers();
    return ok({
      success: true,
      player,
      game: {
        id: gameState.id,
        isStarted: gameState.isStarted,
        gameMode: gameState.gameMode,
        currentRound: gameState.currentRound,
        roundActive: gameState.roundActive,
        connectedPlayers: players.map((p) => p.username),
        accessCode: gameState.accessCode,
      },
    });
  },

  async leave({ body, store }) {
    const username = readUsername(body.username);
    if (username && (await store.deletePlayer(username))) {
      await store.removeRoundWinner(username);
    }
    return ok({ success: true });
  },

  async check({ body, store }) {
    const roundId = parseRoundId(body.roundId);
    const solution = str(body.solution);
    if (roundId === null || !solution) {
      return fail(400, 'roundId and solution required', {
        received: { roundId: body.roundId, solution: solution ? '***' : undefined },
      });
    }
    const gameState = await store.getGameState();
    if (gameState.gameMode === 'controlled') {
      if (roundId !== gameState.currentRound) {
        return fail(400, 'Not the current round', {
          expected: gameState.currentRound,
          received: roundId,
          gameMode: gameState.gameMode,
        });
      }
      if (!gameState.roundActive) {
        return fail(400, 'Round not active yet', { roundActive: false, currentRound: gameState.currentRound });
      }
    }
    const round = gameState.rounds.find((r) => r.id === roundId);
    if (!round) {
      return fail(404, 'Round not found', { roundId, availableRounds: gameState.rounds.map((r) => r.id) });
    }
    const correct = solution.toUpperCase() === round.solution;
    return ok({ correct, solution: correct ? round.solution : undefined });
  },

  async 'complete-round'({ body, store }) {
    const username = readUsername(body.username);
    const roundId = parseRoundId(body.roundId);
    if (!username || roundId === null) return fail(400, 'username and roundId required');
    if (!isValidRoundId(roundId)) return fail(400, 'Invalid round');

    const player = await store.getPlayer(username);
    if (!player) return fail(404, 'Player not found');

    const roundIndex = roundId - 1;
    const timeSeconds = Number(body.timeSeconds);
    const time =
      Number.isFinite(timeSeconds) && timeSeconds > 0
        ? Math.round(timeSeconds)
        : player.roundStartTime
          ? Math.round((Date.now() - player.roundStartTime) / 1000)
          : 60;

    const roundsCompleted = [...player.roundsCompleted];
    const roundTimes = [...player.roundTimes];
    roundsCompleted[roundIndex] = true;
    roundTimes[roundIndex] = time;

    const gameState = await store.getGameState();
    if (gameState.gameMode === 'controlled') {
      await store.updatePlayer(username, { roundsCompleted, roundTimes, hasFoundCurrentRound: true });
      const updated = await store.addRoundWinner(username);
      const players = await store.listPlayers();
      return ok({
        success: true,
        isFinished: false,
        waitingForNextRound: true,
        position: updated.roundWinners.indexOf(username) + 1,
        leaderboard: getLeaderboard(players).slice(0, 5),
      });
    }

    const isFinished = roundsCompleted.every(Boolean);
    const updatedPlayer = await store.updatePlayer(username, {
      roundsCompleted,
      roundTimes,
      ...(isFinished
        ? { isFinished: true, finishedAt: new Date().toISOString() }
        : { currentRound: roundIndex + 1, roundStartTime: Date.now() }),
    });
    const players = await store.listPlayers();
    return ok({
      success: true,
      isFinished,
      nextRound: isFinished ? null : (updatedPlayer?.currentRound ?? roundIndex + 1) + 1,
      leaderboard: getLeaderboard(players).slice(0, 5),
    });
  },
};

// ============================================
// PUT - mise à jour d'une manche (admin)
// ============================================
async function handlePut(body: Body, store: GameStore): Promise<Result> {
  const roundId = parseRoundId(body.roundId);
  if (roundId === null || !body.updates) return fail(400, 'roundId and updates required');

  const gameState = await store.getGameState();
  const roundIndex = gameState.rounds.findIndex((r) => r.id === roundId);
  if (roundIndex === -1) return fail(404, 'Round not found');

  const sanitized = sanitizeRoundUpdates(body.updates);
  if (!sanitized.ok) return fail(400, sanitized.error);

  const rounds = [...gameState.rounds];
  rounds[roundIndex] = { ...rounds[roundIndex], ...sanitized.updates };
  await store.updateGameState({ rounds });
  return ok({ success: true, round: rounds[roundIndex] });
}

// ============================================
// ENTRÉE
// ============================================
export async function handleGameRequest(req: ApiRequest, res: ApiResponse, db: Database): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const store = new GameStore(db);
  const isAdmin = () => getAdminFromHeader(header(req, 'authorization')) !== null;
  let result: Result;

  try {
    if (req.method === 'GET') {
      result = await handleGet(req, store);
    } else if (req.method === 'POST') {
      const actionName = firstQuery(req.query.action) ?? '';
      const action = Object.hasOwn(actions, actionName) ? actions[actionName] : undefined;
      if (!action) {
        result = fail(400, 'Invalid action');
      } else if (ADMIN_ACTIONS.has(actionName) && !isAdmin()) {
        result = fail(401, 'Unauthorized', { message: 'Action réservée à l’administrateur' });
      } else {
        result = await action({ body: parseBody(req.body), req, store, db });
      }
    } else if (req.method === 'PUT') {
      result = isAdmin() ? await handlePut(parseBody(req.body), store) : fail(401, 'Unauthorized');
    } else {
      res.setHeader('Allow', ['GET', 'POST', 'PUT', 'OPTIONS']);
      result = fail(405, `Method ${req.method} not allowed`);
    }
  } catch (error) {
    console.error('API Error:', error);
    result = fail(500, 'Internal server error');
  }

  res.status(result.status).json(result.body);
}
