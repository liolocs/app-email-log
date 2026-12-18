export type EmailEventType = "delivered" | "deferred" | "bounced" | "failed" | "rejected" | "complained";

export interface EmailLogEvent {
	eventId: string;
	messageId: string;
	recipient: string;
	sender: string;
	subject: string;
	domain: string;
	type: EmailEventType;
	terminal: boolean;
	smtpCode: string | null;
	reason: string | null;
	bounceType: string | null;
	occurredAt: number;
}

export interface CurrentMessageState {
	terminal: boolean;
	updatedAt: number;
}

const EVENT_TYPE_PREFIX = "cf.email.sending.message.";
const EVENT_TYPES: readonly EmailEventType[] = ["delivered", "deferred", "bounced", "failed", "rejected", "complained"];

type Loose = Record<string, unknown>;

const isRecord = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const readString = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null);

function decodeBase64Json(text: string): unknown {
	try {
		const binary = atob(text);
		const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));

		return JSON.parse(new TextDecoder().decode(bytes));
	} catch {
		return null;
	}
}

/** JSON message bodies can arrive as an object, a JSON string, or base64 of the JSON, depending on how they were published. */
export function decodeQueueBody(body: unknown): unknown {
	if (isRecord(body)) {
		return body;
	}

	if (typeof body !== "string") {
		return null;
	}

	try {
		const parsed: unknown = JSON.parse(body);

		if (isRecord(parsed)) {
			return parsed;
		}
	} catch {
		return decodeBase64Json(body);
	}

	return decodeBase64Json(body);
}

function eventTypeOf(rawType: unknown): EmailEventType | null {
	const type = readString(rawType);

	if (!type?.startsWith(EVENT_TYPE_PREFIX)) {
		return null;
	}

	const name = type.slice(EVENT_TYPE_PREFIX.length);

	return EVENT_TYPES.find((candidate) => candidate === name) ?? null;
}

function secondsFromTimestamp(timestamp: unknown, fallbackSeconds: number): number {
	const parsed = typeof timestamp === "string" ? Date.parse(timestamp) : Number.NaN;

	return Number.isNaN(parsed) ? fallbackSeconds : Math.floor(parsed / 1000);
}

function domainOf(address: string): string {
	return address.split("@")[1]?.toLowerCase() ?? "";
}

export function parseEmailEvent(raw: unknown, nowSeconds: number): EmailLogEvent | null {
	if (!isRecord(raw) || !isRecord(raw["payload"])) {
		return null;
	}

	const type = eventTypeOf(raw["type"]);
	const payload = raw["payload"];
	const messageId = readString(payload["messageId"]);
	const recipient = readString(payload["recipient"]);

	if (!type || !messageId || !recipient) {
		return null;
	}

	const source = isRecord(raw["source"]) ? raw["source"] : {};
	const metadata = isRecord(raw["metadata"]) ? raw["metadata"] : {};
	const delivery = isRecord(payload["delivery"]) ? payload["delivery"] : {};
	const bounce = isRecord(payload["bounce"]) ? payload["bounce"] : {};
	const sender = readString(payload["sender"]) ?? "";
	const occurredAt = secondsFromTimestamp(metadata["eventTimestamp"], nowSeconds);

	return {
		eventId: readString(payload["eventId"]) ?? `${messageId}:${recipient.toLowerCase()}:${type}:${occurredAt}`,
		messageId,
		recipient,
		sender,
		subject: readString(payload["subject"]) ?? "",
		domain: readString(source["domain"])?.toLowerCase() ?? domainOf(sender),
		type,
		terminal: typeof payload["terminal"] === "boolean" ? payload["terminal"] : type !== "deferred",
		smtpCode: readString(delivery["smtpStatusCode"]),
		reason: readString(bounce["reason"]) ?? readString(delivery["smtpResponse"]),
		bounceType: readString(bounce["type"]),
		occurredAt,
	};
}

const MESSAGE_KEY_MAX_LENGTH = 191;

export function messageKey({ messageId, recipient }: { messageId: string; recipient: string }): string {
	return `${messageId}|${recipient.toLowerCase()}`.slice(0, MESSAGE_KEY_MAX_LENGTH);
}

/** A retry notice never replaces a final outcome, and among final outcomes the later one wins (a complaint can follow a delivery). */
export function shouldApplyEvent({ current, event }: { current: CurrentMessageState | null; event: EmailLogEvent }): boolean {
	if (!current) {
		return true;
	}

	if (current.terminal && !event.terminal) {
		return false;
	}

	return event.occurredAt >= current.updatedAt;
}
