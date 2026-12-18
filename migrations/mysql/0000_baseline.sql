CREATE TABLE `email_log_messages` (
	`message_key` varchar(191) NOT NULL,
	`message_id` varchar(191) NOT NULL,
	`recipient` varchar(191) NOT NULL,
	`sender` longtext NOT NULL DEFAULT (''),
	`subject` longtext NOT NULL DEFAULT (''),
	`domain` varchar(191) NOT NULL DEFAULT '',
	`status` varchar(191) NOT NULL,
	`terminal` int NOT NULL DEFAULT 0,
	`smtp_code` varchar(191),
	`reason` longtext,
	`bounce_type` varchar(191),
	`first_seen_at` bigint NOT NULL,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `email_log_messages_message_key` PRIMARY KEY(`message_key`)
);
--> statement-breakpoint
CREATE INDEX `email_log_messages_updated_idx` ON `email_log_messages` (`updated_at`);
--> statement-breakpoint
CREATE INDEX `email_log_messages_status_idx` ON `email_log_messages` (`status`,`updated_at`);
--> statement-breakpoint
CREATE INDEX `email_log_messages_domain_idx` ON `email_log_messages` (`domain`,`updated_at`);
--> statement-breakpoint
CREATE TABLE `email_log_events` (
	`id` varchar(191) NOT NULL,
	`message_key` varchar(191) NOT NULL,
	`type` varchar(191) NOT NULL,
	`occurred_at` bigint NOT NULL,
	`smtp_code` varchar(191),
	`reason` longtext,
	`bounce_type` varchar(191),
	`received_at` bigint NOT NULL,
	CONSTRAINT `email_log_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `email_log_events_message_idx` ON `email_log_events` (`message_key`,`occurred_at`);
--> statement-breakpoint
CREATE INDEX `email_log_events_occurred_idx` ON `email_log_events` (`occurred_at`);
--> statement-breakpoint
CREATE TABLE `email_log_state` (
	`key` varchar(191) NOT NULL,
	`value` longtext NOT NULL,
	`updated_at` bigint NOT NULL,
	CONSTRAINT `email_log_state_key` PRIMARY KEY(`key`)
);
