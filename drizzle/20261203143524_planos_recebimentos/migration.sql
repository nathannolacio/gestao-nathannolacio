CREATE TYPE "plan_cancel_reason" AS ENUM('declined', 'cancelled', 'other');--> statement-breakpoint
CREATE TYPE "receipt_method" AS ENUM('pix', 'asaas_card', 'asaas_boleto', 'asaas_pix', 'cash', 'other');--> statement-breakpoint
CREATE TABLE "plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"client_id" uuid NOT NULL,
	"proposal_id" uuid UNIQUE,
	"live_at" date NOT NULL,
	"billing_starts_at" date NOT NULL,
	"due_day" smallint NOT NULL,
	"prices" jsonb NOT NULL,
	"generated_through" varchar(7),
	"courtesy_notice_at" date,
	"cancelled_at" date,
	"cancel_reason" "plan_cancel_reason",
	"cancel_note" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "receivables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"client_id" uuid NOT NULL,
	"proposal_id" uuid,
	"plan_id" uuid,
	"plan_month" varchar(7),
	"description" varchar(100) NOT NULL,
	"expected_amount" integer NOT NULL,
	"expected_date" date,
	"received_amount" integer,
	"received_date" date,
	"method" "receipt_method",
	"last_charged_at" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "receivables_plan_id_plan_month_unique" UNIQUE("plan_id","plan_month")
);
--> statement-breakpoint
ALTER TABLE "proposals" ADD COLUMN "live_at" date;--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_client_id_clients_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id");--> statement-breakpoint
ALTER TABLE "plans" ADD CONSTRAINT "plans_proposal_id_proposals_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id");--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_client_id_clients_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id");--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_proposal_id_proposals_id_fkey" FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id");--> statement-breakpoint
ALTER TABLE "receivables" ADD CONSTRAINT "receivables_plan_id_plans_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "plans"("id");