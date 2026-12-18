import { isUniqueConstraintError, type PluginContext } from "@mailflare/plugin-sdk";
import { messageKey, shouldApplyEvent, type EmailLogEvent } from "./events";

/*
 * The SQL runs on SQLite, PostgreSQL and MySQL. Timestamps are stored in seconds, and drivers differ in
 * whether integers come back as numbers or strings, so every number is converted.
 */

export interface MessageRow {
	messageId: string;
	recipient: string;
	sender: string;
	subject: string;
	domain: string;
	status: string;
	terminal: boolean;
	smtpCode: string | null;
	reason: string | null;
	bounceType: string | null;
	firstSeenAt: string;
	updatedAt: string;
}

export interface MessageFilters {
	status: string;
	domain: string;
	search: string;
	limit: number;
	offset: number;
}

export interface PullState {
	lastPullAt: string | null;
	lastError: string | null;
	backlog: number;
	stored: number;
}

type RawMessage = Record<string, unknown>;

const PAGE_SIZE_MAX = 100;

const database = (ctx: PluginContext) => ctx.db!;
const toSeconds = (date: Date) => Math.floor(date.getTime() / 1000);
const toIso = (seconds: unknown) => new Date(Number(seconds) * 1000).toISOString();
const textOrNull = (value: unknown) => (typeof value === "string" ? value : null);

function toMessageRow(row: RawMessage): MessageRow {
	return {
		messageId: String(row["message_id"]),
		recipient: String(row["recipient"]),
		sender: String(row["sender"] ?? ""),
		subject: String(row["subject"] ?? ""),
		domain: String(row["domain"] ?? ""),
		status: String(row["status"]),
		terminal: Number(row["terminal"]) === 1,
		smtpCode: textOrNull(row["smtp_code"]),
		reason: textOrNull(row["reason"]),
		bounceType: textOrNull(row["bounce_type"]),
		firstSeenAt: toIso(row["first_seen_at"]),
		updatedAt: toIso(row["updated_at"]),
	};
}

async function insertEventOnce(ctx: PluginContext, event: EmailLogEvent, key: string): Promise<boolean> {
	const db = database(ctx);
	const known = await db.prepare("SELECT id FROM email_log_events WHERE id = ?").bind(event.eventId).first();

	if (known) {
		return false;
	}

	try {
		await db
			.prepare(
				"INSERT INTO email_log_events (id, message_key, type, occurred_at, smtp_code, reason, bounce_type, received_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
			)
			.bind(event.eventId, key, event.type, event.occurredAt, event.smtpCode, event.reason, event.bounceType, toSeconds(new Date()))
			.run();

		return true;
	} catch (error) {
		if (isUniqueConstraintError(error)) {
			return false;
		}

		throw error;
	}
}

async function upsertMessage(ctx: PluginContext, event: EmailLogEvent, key: string): Promise<void> {
	const db = database(ctx);
	const current = await db
		.prepare("SELECT terminal, updated_at FROM email_log_messages WHERE message_key = ?")
		.bind(key)
		.first<{ terminal: unknown; updated_at: unknown }>();

	if (!current) {
		await db
			.prepare(
				"INSERT INTO email_log_messages (message_key, message_id, recipient, sender, subject, domain, status, terminal, smtp_code, reason, bounce_type, first_seen_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
			)
			.bind(key, event.messageId, event.recipient, event.sender, event.subject, event.domain, event.type, event.terminal ? 1 : 0, event.smtpCode, event.reason, event.bounceType, event.occurredAt, event.occurredAt)
			.run();

		return;
	}

	const state = { terminal: Number(current.terminal) === 1, updatedAt: Number(current.updated_at) };

	if (!shouldApplyEvent({ current: state, event })) {
		return;
	}

	await db
		.prepare(
			"UPDATE email_log_messages SET status = ?, terminal = ?, smtp_code = ?, reason = ?, bounce_type = ?, updated_at = ? WHERE message_key = ?",
		)
		.bind(event.type, event.terminal ? 1 : 0, event.smtpCode, event.reason, event.bounceType, event.occurredAt, key)
		.run();
}

/** Returns false when the event was already recorded (queues deliver at least once). */
export async function recordEvent(ctx: PluginContext, event: EmailLogEvent): Promise<boolean> {
	const key = messageKey(event);
	const isNew = await insertEventOnce(ctx, event, key);

	if (isNew) {
		await upsertMessage(ctx, event, key);
	}

	return isNew;
}

function buildWhere(filters: Pick<MessageFilters, "status" | "domain" | "search">): { clause: string; values: string[] } {
	const conditions: string[] = [];
	const values: string[] = [];

	if (filters.status) {
		conditions.push("status = ?");
		values.push(filters.status);
	}

	if (filters.domain) {
		conditions.push("domain = ?");
		values.push(filters.domain);
	}

	if (filters.search) {
		const pattern = `%${filters.search.toLowerCase()}%`;

		conditions.push("(LOWER(recipient) LIKE ? OR LOWER(subject) LIKE ?)");
		values.push(pattern, pattern);
	}

	return { clause: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "", values };
}

export async function listMessages(ctx: PluginContext, filters: MessageFilters): Promise<{ messages: MessageRow[]; total: number }> {
	const db = database(ctx);
	const { clause, values } = buildWhere(filters);
	const limit = Math.min(Math.max(filters.limit, 1), PAGE_SIZE_MAX);
	const rows = await db
		.prepare(`SELECT * FROM email_log_messages ${clause} ORDER BY updated_at DESC LIMIT ${limit} OFFSET ${Math.max(filters.offset, 0)}`)
		.bind(...values)
		.all();
	const count = await db.prepare(`SELECT COUNT(*) AS total FROM email_log_messages ${clause}`).bind(...values).first<{ total: unknown }>();

	return { messages: rows.map(toMessageRow), total: Number(count?.total ?? 0) };
}

export async function listDomains(ctx: PluginContext): Promise<string[]> {
	const rows = await database(ctx).prepare("SELECT DISTINCT domain FROM email_log_messages ORDER BY domain").all<{ domain: string }>();

	return rows.map((row) => row.domain).filter(Boolean);
}

async function readStateValue(ctx: PluginContext, key: string): Promise<string | null> {
	const row = await database(ctx).prepare("SELECT state_value FROM email_log_state WHERE state_key = ?").bind(key).first<{ state_value: string }>();

	return row?.state_value ?? null;
}

async function writeStateValue(ctx: PluginContext, key: string, value: string): Promise<void> {
	const db = database(ctx);
	const now = toSeconds(new Date());
	const existing = await readStateValue(ctx, key);

	if (existing === null) {
		await db.prepare("INSERT INTO email_log_state (state_key, state_value, updated_at) VALUES (?, ?, ?)").bind(key, value, now).run();

		return;
	}

	await db.prepare("UPDATE email_log_state SET state_value = ?, updated_at = ? WHERE state_key = ?").bind(value, now, key).run();
}

export async function readPullState(ctx: PluginContext): Promise<PullState> {
	const [lastPullAt, lastError, backlog, stored] = await Promise.all([
		readStateValue(ctx, "last_pull_at"),
		readStateValue(ctx, "last_error"),
		readStateValue(ctx, "backlog"),
		readStateValue(ctx, "stored"),
	]);

	return {
		lastPullAt: lastPullAt ? toIso(lastPullAt) : null,
		lastError: lastError || null,
		backlog: Number(backlog ?? 0),
		stored: Number(stored ?? 0),
	};
}

export async function writePullState(ctx: PluginContext, patch: { error: string | null; backlog?: number; storedNow?: number }): Promise<void> {
	await writeStateValue(ctx, "last_pull_at", String(toSeconds(new Date())));
	await writeStateValue(ctx, "last_error", patch.error ?? "");

	if (patch.backlog !== undefined) {
		await writeStateValue(ctx, "backlog", String(patch.backlog));
	}

	if (patch.storedNow) {
		const previous = Number((await readStateValue(ctx, "stored")) ?? 0);

		await writeStateValue(ctx, "stored", String(previous + patch.storedNow));
	}
}

export async function purgeOlderThan(ctx: PluginContext, cutoff: Date): Promise<void> {
	const db = database(ctx);
	const cutoffSeconds = toSeconds(cutoff);

	await db.prepare("DELETE FROM email_log_events WHERE occurred_at < ?").bind(cutoffSeconds).run();
	await db.prepare("DELETE FROM email_log_messages WHERE updated_at < ?").bind(cutoffSeconds).run();
}
