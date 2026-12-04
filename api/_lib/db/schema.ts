import { bigint, boolean, integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import type { RoundConfig } from '../game/types.js';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** État de la partie. Le jeu ne gère qu'une partie à la fois : une seule ligne (key = 'current'). */
export const gameState = pgTable('game_state', {
  key: text('key').primaryKey(),
  gameId: text('game_id').notNull(),
  rounds: jsonb('rounds').$type<RoundConfig[]>().notNull(),
  isStarted: boolean('is_started').notNull().default(false),
  startedAt: ts('started_at'),
  createdAt: ts('created_at').notNull().defaultNow(),
  gameMode: text('game_mode', { enum: ['free', 'controlled'] }).notNull().default('free'),
  currentRound: integer('current_round').notNull().default(0),
  roundActive: boolean('round_active').notNull().default(false),
  roundWinners: text('round_winners').array().notNull().default(sql`'{}'::text[]`),
  revealedHints: integer('revealed_hints').array().notNull(),
  resetAt: ts('reset_at'),
  accessCode: text('access_code'),
  isActive: boolean('is_active').notNull().default(false),
  expiresAt: ts('expires_at'),
  adminCreatedAt: ts('admin_created_at'),
  adminSessionId: text('admin_session_id'),
  adminConnectedAt: ts('admin_connected_at'),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Un joueur par ligne : les mises à jour concurrentes de joueurs différents ne s'écrasent plus. */
export const players = pgTable('players', {
  username: text('username').primaryKey(),
  avatar: text('avatar'),
  joinedAt: ts('joined_at').notNull().defaultNow(),
  currentRound: integer('current_round').notNull().default(0),
  roundsCompleted: boolean('rounds_completed').array().notNull(),
  roundTimes: integer('round_times').array().notNull(),
  isFinished: boolean('is_finished').notNull().default(false),
  finishedAt: ts('finished_at'),
  roundStartTime: bigint('round_start_time', { mode: 'number' }),
  hasFoundCurrentRound: boolean('has_found_current_round').notNull().default(false),
});

export const adminUsers = pgTable('admin_users', {
  username: text('username').primaryKey(),
  passwordHash: text('password_hash').notNull(),
  createdAt: ts('created_at').notNull().defaultNow(),
});
