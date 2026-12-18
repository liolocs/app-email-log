export type MigrationDialect = "sqlite" | "postgres" | "mysql";

export interface PluginMigration {
	name: string;
	statements: string[];
}

interface ColumnTypes {
	indexedText: string;
	longText: string;
	timestamp: string;
}

const COLUMN_TYPES: Record<MigrationDialect, ColumnTypes> = {
	sqlite: { indexedText: "text", longText: "text", timestamp: "integer" },
	postgres: { indexedText: "text", longText: "text", timestamp: "bigint" },
	mysql: { indexedText: "varchar(191)", longText: "longtext", timestamp: "bigint" },
};

function baselineStatements(dialect: MigrationDialect): string[] {
	const { indexedText, longText, timestamp } = COLUMN_TYPES[dialect];

	return [
		`CREATE TABLE email_log_messages (
			message_key ${indexedText} PRIMARY KEY NOT NULL,
			message_id ${indexedText} NOT NULL,
			recipient ${indexedText} NOT NULL,
			sender ${longText} NOT NULL,
			subject ${longText} NOT NULL,
			domain ${indexedText} NOT NULL,
			status ${indexedText} NOT NULL,
			terminal integer NOT NULL,
			smtp_code ${indexedText},
			reason ${longText},
			bounce_type ${indexedText},
			first_seen_at ${timestamp} NOT NULL,
			updated_at ${timestamp} NOT NULL
		)`,
		"CREATE INDEX email_log_messages_updated_idx ON email_log_messages (updated_at)",
		"CREATE INDEX email_log_messages_status_idx ON email_log_messages (status, updated_at)",
		"CREATE INDEX email_log_messages_domain_idx ON email_log_messages (domain, updated_at)",
		`CREATE TABLE email_log_events (
			id ${indexedText} PRIMARY KEY NOT NULL,
			message_key ${indexedText} NOT NULL,
			type ${indexedText} NOT NULL,
			occurred_at ${timestamp} NOT NULL,
			smtp_code ${indexedText},
			reason ${longText},
			bounce_type ${indexedText},
			received_at ${timestamp} NOT NULL
		)`,
		"CREATE INDEX email_log_events_message_idx ON email_log_events (message_key, occurred_at)",
		"CREATE INDEX email_log_events_occurred_idx ON email_log_events (occurred_at)",
		`CREATE TABLE email_log_state (
			state_key ${indexedText} PRIMARY KEY NOT NULL,
			state_value ${longText} NOT NULL,
			updated_at ${timestamp} NOT NULL
		)`,
	];
}

export const migrations: Record<MigrationDialect, PluginMigration[]> = {
	sqlite: [{ name: "0000_baseline", statements: baselineStatements("sqlite") }],
	postgres: [{ name: "0000_baseline", statements: baselineStatements("postgres") }],
	mysql: [{ name: "0000_baseline", statements: baselineStatements("mysql") }],
};
