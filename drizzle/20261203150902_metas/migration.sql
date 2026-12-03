CREATE TABLE "finance_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1,
	"weekly_minutes" integer NOT NULL,
	"paid_percent" smallint NOT NULL,
	"project_minutes" integer NOT NULL,
	"plan_minutes" integer NOT NULL,
	"long_term_goal" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "monthly_goals" (
	"month" varchar(7) PRIMARY KEY,
	"projects" smallint NOT NULL,
	"value" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "worked_minutes" integer;