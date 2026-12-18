CREATE TABLE "email_log_messages" (
	"message_key" text PRIMARY KEY NOT NULL,
	"message_id" text NOT NULL,
	"recipient" text NOT NULL,
	"sender" text DEFAULT '' NOT NULL,
	"subject" text DEFAULT '' NOT NULL,
	"domain" text DEFAULT '' NOT NULL,
	"status" text NOT NULL,
	"terminal" integer DEFAULT 0 NOT NULL,
	"smtp_code" text,
	"reason" text,
	"bounce_type" text,
	"first_seen_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX "email_log_messages_updated_idx" ON "email_log_messages" USING btree ("updated_at");
--> statement-breakpoint
CREATE INDEX "email_log_messages_status_idx" ON "email_log_messages" USING btree ("status","updated_at");
--> statement-breakpoint
CREATE INDEX "email_log_messages_domain_idx" ON "email_log_messages" USING btree ("domain","updated_at");
--> statement-breakpoint
CREATE TABLE "email_log_events" (
	"id" text PRIMARY KEY NOT NULL,
	"message_key" text NOT NULL,
	"type" text NOT NULL,
	"occurred_at" bigint NOT NULL,
	"smtp_code" text,
	"reason" text,
	"bounce_type" text,
	"received_at" bigint NOT NULL
);
--> statement-breakpoint
CREATE INDEX "email_log_events_message_idx" ON "email_log_events" USING btree ("message_key","occurred_at");
--> statement-breakpoint
CREATE INDEX "email_log_events_occurred_idx" ON "email_log_events" USING btree ("occurred_at");
--> statement-breakpoint
CREATE TABLE "email_log_state" (
	"key" text PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" bigint NOT NULL
);
