CREATE TABLE `email_log_messages` (
	`message_key` text PRIMARY KEY NOT NULL,
	`message_id` text NOT NULL,
	`recipient` text NOT NULL,
	`sender` text NOT NULL DEFAULT '',
	`subject` text NOT NULL DEFAULT '',
	`domain` text NOT NULL DEFAULT '',
	`status` text NOT NULL,
	`terminal` integer NOT NULL DEFAULT 0,
	`smtp_code` text,
	`reason` text,
	`bounce_type` text,
	`first_seen_at` integer NOT NULL,
	`updated_at` integer NOT NULL
)
--> statement-breakpoint
CREATE INDEX `email_log_messages_updated_idx` ON `email_log_messages` (`updated_at`)
--> statement-breakpoint
CREATE INDEX `email_log_messages_status_idx` ON `email_log_messages` (`status`, `updated_at`)
--> statement-breakpoint
CREATE INDEX `email_log_messages_domain_idx` ON `email_log_messages` (`domain`, `updated_at`)
--> statement-breakpoint
CREATE TABLE `email_log_events` (
	`id` text PRIMARY KEY NOT NULL,
	`message_key` text NOT NULL,
	`type` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`smtp_code` text,
	`reason` text,
	`bounce_type` text,
	`received_at` integer NOT NULL
)
--> statement-breakpoint
CREATE INDEX `email_log_events_message_idx` ON `email_log_events` (`message_key`, `occurred_at`)
--> statement-breakpoint
CREATE INDEX `email_log_events_occurred_idx` ON `email_log_events` (`occurred_at`)
--> statement-breakpoint
CREATE TABLE `email_log_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
)
