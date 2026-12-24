CREATE TYPE "public"."company_goal_status" AS ENUM('ACTIVE', 'COMPLETED', 'ABANDONED');--> statement-breakpoint
CREATE TYPE "public"."onboarding_status" AS ENUM('IN_PROGRESS', 'COMPLETED', 'ABANDONED');--> statement-breakpoint
CREATE TABLE "company_goals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"source_session_id" uuid,
	"title" text NOT NULL,
	"description" text,
	"category" text,
	"status" "company_goal_status" DEFAULT 'ACTIVE' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"session_id" uuid NOT NULL,
	"question_key" text NOT NULL,
	"answer_text" text,
	"extracted" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "onboarding_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid,
	"user_id" uuid NOT NULL,
	"current_stage" integer DEFAULT 1 NOT NULL,
	"status" "onboarding_status" DEFAULT 'IN_PROGRESS' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "company_profiles" ADD COLUMN "location" text;--> statement-breakpoint
ALTER TABLE "company_profiles" ADD COLUMN "founded_year" integer;--> statement-breakpoint
ALTER TABLE "company_profiles" ADD COLUMN "main_challenge" text;--> statement-breakpoint
ALTER TABLE "company_goals" ADD CONSTRAINT "company_goals_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "company_goals" ADD CONSTRAINT "company_goals_source_session_id_onboarding_sessions_id_fk" FOREIGN KEY ("source_session_id") REFERENCES "public"."onboarding_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_answers" ADD CONSTRAINT "onboarding_answers_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_answers" ADD CONSTRAINT "onboarding_answers_session_id_onboarding_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."onboarding_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_sessions" ADD CONSTRAINT "onboarding_sessions_company_id_companies_id_fk" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "onboarding_sessions" ADD CONSTRAINT "onboarding_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "company_goals_company_status_idx" ON "company_goals" USING btree ("company_id","status");--> statement-breakpoint
CREATE INDEX "onboarding_answers_session_idx" ON "onboarding_answers" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "onboarding_answers_company_idx" ON "onboarding_answers" USING btree ("company_id");--> statement-breakpoint
CREATE UNIQUE INDEX "onboarding_sessions_active_user_idx" ON "onboarding_sessions" USING btree ("user_id") WHERE "onboarding_sessions"."status" = 'IN_PROGRESS';--> statement-breakpoint
CREATE INDEX "onboarding_sessions_company_idx" ON "onboarding_sessions" USING btree ("company_id");