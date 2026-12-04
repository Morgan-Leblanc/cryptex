CREATE TABLE "admin_users" (
	"username" text PRIMARY KEY NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_state" (
	"key" text PRIMARY KEY NOT NULL,
	"game_id" text NOT NULL,
	"rounds" jsonb NOT NULL,
	"is_started" boolean DEFAULT false NOT NULL,
	"started_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"game_mode" text DEFAULT 'free' NOT NULL,
	"current_round" integer DEFAULT 0 NOT NULL,
	"round_active" boolean DEFAULT false NOT NULL,
	"round_winners" text[] DEFAULT '{}'::text[] NOT NULL,
	"revealed_hints" integer[] NOT NULL,
	"reset_at" timestamp with time zone,
	"access_code" text,
	"is_active" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp with time zone,
	"admin_created_at" timestamp with time zone,
	"admin_session_id" text,
	"admin_connected_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players" (
	"username" text PRIMARY KEY NOT NULL,
	"avatar" text,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"current_round" integer DEFAULT 0 NOT NULL,
	"rounds_completed" boolean[] NOT NULL,
	"round_times" integer[] NOT NULL,
	"is_finished" boolean DEFAULT false NOT NULL,
	"finished_at" timestamp with time zone,
	"round_start_time" bigint,
	"has_found_current_round" boolean DEFAULT false NOT NULL
);
