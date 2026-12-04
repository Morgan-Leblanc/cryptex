// Accès base de données pour l'état du jeu et les joueurs.
import { asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { gameState as gameStateTable, players as playersTable } from '../db/schema.js';
import { createDefaultGameState } from './logic.js';
import type { GameState, Player } from './types.js';

export const GAME_KEY = 'current';

type GameRow = typeof gameStateTable.$inferSelect;
type GameInsert = typeof gameStateTable.$inferInsert;
type PlayerRow = typeof playersTable.$inferSelect;
type PlayerInsert = typeof playersTable.$inferInsert;

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null);
const date = (s: string | null): Date | null => (s ? new Date(s) : null);

function rowToGameState(row: GameRow): GameState {
  return {
    id: row.gameId,
    rounds: row.rounds,
    isStarted: row.isStarted,
    startedAt: iso(row.startedAt),
    createdAt: row.createdAt.toISOString(),
    gameMode: row.gameMode,
    currentRound: row.currentRound,
    roundActive: row.roundActive,
    roundWinners: row.roundWinners,
    revealedHints: row.revealedHints,
    resetAt: iso(row.resetAt),
    accessCode: row.accessCode,
    isActive: row.isActive,
    expiresAt: iso(row.expiresAt),
    adminCreatedAt: iso(row.adminCreatedAt),
    adminSessionId: row.adminSessionId,
    adminConnectedAt: iso(row.adminConnectedAt),
  };
}

function gameStateToRow(state: Partial<GameState>): Partial<GameInsert> {
  const row: Partial<GameInsert> = {};
  if (state.id !== undefined) row.gameId = state.id;
  if (state.rounds !== undefined) row.rounds = state.rounds;
  if (state.isStarted !== undefined) row.isStarted = state.isStarted;
  if (state.startedAt !== undefined) row.startedAt = date(state.startedAt);
  if (state.createdAt !== undefined) row.createdAt = new Date(state.createdAt);
  if (state.gameMode !== undefined) row.gameMode = state.gameMode;
  if (state.currentRound !== undefined) row.currentRound = state.currentRound;
  if (state.roundActive !== undefined) row.roundActive = state.roundActive;
  if (state.roundWinners !== undefined) row.roundWinners = state.roundWinners;
  if (state.revealedHints !== undefined) row.revealedHints = state.revealedHints;
  if (state.resetAt !== undefined) row.resetAt = date(state.resetAt);
  if (state.accessCode !== undefined) row.accessCode = state.accessCode;
  if (state.isActive !== undefined) row.isActive = state.isActive;
  if (state.expiresAt !== undefined) row.expiresAt = date(state.expiresAt);
  if (state.adminCreatedAt !== undefined) row.adminCreatedAt = date(state.adminCreatedAt);
  if (state.adminSessionId !== undefined) row.adminSessionId = state.adminSessionId;
  if (state.adminConnectedAt !== undefined) row.adminConnectedAt = date(state.adminConnectedAt);
  return row;
}

function rowToPlayer(row: PlayerRow): Player {
  return {
    username: row.username,
    joinedAt: row.joinedAt.toISOString(),
    currentRound: row.currentRound,
    roundsCompleted: row.roundsCompleted,
    roundTimes: row.roundTimes,
    isFinished: row.isFinished,
    finishedAt: iso(row.finishedAt),
    roundStartTime: row.roundStartTime,
    hasFoundCurrentRound: row.hasFoundCurrentRound,
    avatar: row.avatar ?? undefined,
  };
}

function playerToRow(player: Partial<Player>): Partial<PlayerInsert> {
  const row: Partial<PlayerInsert> = {};
  if (player.username !== undefined) row.username = player.username;
  if (player.avatar !== undefined) row.avatar = player.avatar;
  if (player.joinedAt !== undefined) row.joinedAt = new Date(player.joinedAt);
  if (player.currentRound !== undefined) row.currentRound = player.currentRound;
  if (player.roundsCompleted !== undefined) row.roundsCompleted = player.roundsCompleted;
  if (player.roundTimes !== undefined) row.roundTimes = player.roundTimes;
  if (player.isFinished !== undefined) row.isFinished = player.isFinished;
  if (player.finishedAt !== undefined) row.finishedAt = date(player.finishedAt);
  if (player.roundStartTime !== undefined) row.roundStartTime = player.roundStartTime;
  if (player.hasFoundCurrentRound !== undefined) row.hasFoundCurrentRound = player.hasFoundCurrentRound;
  return row;
}

export class GameStore {
  constructor(private readonly db: Database) {}

  /** Retourne l'état courant, en créant l'état par défaut s'il n'existe pas encore. */
  async getGameState(): Promise<GameState> {
    const [row] = await this.db.select().from(gameStateTable).where(eq(gameStateTable.key, GAME_KEY));
    if (row) return rowToGameState(row);
    const defaults = createDefaultGameState();
    await this.db
      .insert(gameStateTable)
      .values({ ...(gameStateToRow(defaults) as GameInsert), key: GAME_KEY })
      .onConflictDoNothing();
    const [created] = await this.db.select().from(gameStateTable).where(eq(gameStateTable.key, GAME_KEY));
    return rowToGameState(created);
  }

  /** Met à jour uniquement les champs fournis (pas d'écrasement des autres colonnes). */
  async updateGameState(patch: Partial<GameState>): Promise<GameState> {
    await this.getGameState();
    const [row] = await this.db
      .update(gameStateTable)
      .set({ ...gameStateToRow(patch), updatedAt: new Date() })
      .where(eq(gameStateTable.key, GAME_KEY))
      .returning();
    return rowToGameState(row);
  }

  /** Remplace entièrement la partie et supprime tous les joueurs (transaction). */
  async replaceGame(state: GameState): Promise<GameState> {
    return this.db.transaction(async (tx) => {
      await tx.delete(playersTable);
      const values = { ...(gameStateToRow(state) as GameInsert), key: GAME_KEY, updatedAt: new Date() };
      const [row] = await tx
        .insert(gameStateTable)
        .values(values)
        .onConflictDoUpdate({ target: gameStateTable.key, set: values })
        .returning();
      return rowToGameState(row);
    });
  }

  /** Ajoute un gagnant à la manche courante de façon atomique (pas de doublon, ordre d'arrivée conservé). */
  async addRoundWinner(username: string): Promise<GameState> {
    await this.db
      .update(gameStateTable)
      .set({
        roundWinners: sql`array_append(${gameStateTable.roundWinners}, ${username}::text)`,
        updatedAt: new Date(),
      })
      .where(sql`${gameStateTable.key} = ${GAME_KEY} AND NOT (${username}::text = ANY(${gameStateTable.roundWinners}))`);
    return this.getGameState();
  }

  async removeRoundWinner(username: string): Promise<void> {
    await this.db
      .update(gameStateTable)
      .set({ roundWinners: sql`array_remove(${gameStateTable.roundWinners}, ${username}::text)` })
      .where(eq(gameStateTable.key, GAME_KEY));
  }

  async listPlayers(): Promise<Player[]> {
    const rows = await this.db.select().from(playersTable).orderBy(asc(playersTable.joinedAt));
    return rows.map(rowToPlayer);
  }

  async getPlayer(username: string): Promise<Player | null> {
    const [row] = await this.db.select().from(playersTable).where(eq(playersTable.username, username));
    return row ? rowToPlayer(row) : null;
  }

  /** Insère le joueur s'il n'existe pas ; sinon ne touche qu'à l'avatar (si fourni). */
  async upsertPlayer(player: Player): Promise<Player> {
    const values = playerToRow(player) as PlayerInsert;
    const query = this.db.insert(playersTable).values(values);
    const [row] = player.avatar
      ? await query.onConflictDoUpdate({ target: playersTable.username, set: { avatar: player.avatar } }).returning()
      : await query.onConflictDoNothing().returning();
    return row ? rowToPlayer(row) : ((await this.getPlayer(player.username)) as Player);
  }

  async updatePlayer(username: string, patch: Partial<Player>): Promise<Player | null> {
    const [row] = await this.db
      .update(playersTable)
      .set(playerToRow(patch))
      .where(eq(playersTable.username, username))
      .returning();
    return row ? rowToPlayer(row) : null;
  }

  async updateAllPlayers(patch: Partial<Player>): Promise<void> {
    await this.db.update(playersTable).set(playerToRow(patch));
  }

  /** Marque comme terminés tous les joueurs ayant complété toutes les manches. */
  async finishPlayersWithAllRounds(now: Date): Promise<void> {
    await this.db
      .update(playersTable)
      .set({ isFinished: true, finishedAt: now })
      .where(sql`${playersTable.isFinished} = false AND false <> ALL(${playersTable.roundsCompleted})`);
  }

  async deletePlayer(username: string): Promise<boolean> {
    const rows = await this.db.delete(playersTable).where(eq(playersTable.username, username)).returning();
    return rows.length > 0;
  }

  async deleteAllPlayers(): Promise<void> {
    await this.db.delete(playersTable);
  }
}
