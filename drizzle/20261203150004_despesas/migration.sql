CREATE TYPE "expense_category" AS ENUM('tools', 'hosting', 'ads', 'equipment', 'fees', 'other');--> statement-breakpoint
CREATE TYPE "expense_frequency" AS ENUM('monthly', 'yearly');--> statement-breakpoint
CREATE TABLE "expense_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"description" varchar(100) NOT NULL,
	"category" "expense_category" NOT NULL,
	"amount" integer NOT NULL,
	"frequency" "expense_frequency" NOT NULL,
	"anchor_date" date NOT NULL,
	"anchor_occurrence" smallint DEFAULT 1 NOT NULL,
	"occurrences" smallint,
	"generated" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"description" varchar(100) NOT NULL,
	"category" "expense_category" NOT NULL,
	"amount" integer NOT NULL,
	"date" date NOT NULL,
	"series_id" uuid,
	"occurrence" smallint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_series_id_occurrence_unique" UNIQUE("series_id","occurrence")
);
--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_series_id_expense_series_id_fkey" FOREIGN KEY ("series_id") REFERENCES "expense_series"("id");