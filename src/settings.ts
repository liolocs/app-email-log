export interface SettingsView {
	accountId: string;
	queueId: string;
	retentionDays: number;
	hasToken: boolean;
}

const CLOUDFLARE_ID_PATTERN = /^[A-Za-z0-9]{16,64}$/;
const API_TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,200}$/;
const RETENTION_RANGE = { min: 7, max: 730 };
const DEFAULT_RETENTION_DAYS = 90;

type Loose = Record<string, unknown>;

const isRecord = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const trimmed = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function readRetentionDays(settings: Loose): number {
	const configured = Number(settings["retentionDays"]);

	if (!Number.isFinite(configured) || configured <= 0) {
		return DEFAULT_RETENTION_DAYS;
	}

	return Math.min(Math.max(Math.floor(configured), RETENTION_RANGE.min), RETENTION_RANGE.max);
}

export function readSettingsView(settings: Loose): SettingsView {
	return {
		accountId: trimmed(settings["accountId"]),
		queueId: trimmed(settings["queueId"]),
		retentionDays: readRetentionDays(settings),
		hasToken: trimmed(settings["apiToken"]) !== "",
	};
}

/** Null when any provided field is invalid. An empty or missing API token leaves the stored one unchanged. */
export function buildSettingsPatch(body: unknown): Loose | null {
	if (!isRecord(body)) {
		return null;
	}

	const patch: Loose = {};

	for (const name of ["accountId", "queueId"] as const) {
		const value = trimmed(body[name]);

		if (value && !CLOUDFLARE_ID_PATTERN.test(value)) {
			return null;
		}

		if (value) {
			patch[name] = value;
		}
	}

	const apiToken = trimmed(body["apiToken"]);

	if (apiToken && !API_TOKEN_PATTERN.test(apiToken)) {
		return null;
	}

	if (apiToken) {
		patch["apiToken"] = apiToken;
	}

	if (body["retentionDays"] !== undefined) {
		const days = Number(body["retentionDays"]);

		if (!Number.isInteger(days) || days < RETENTION_RANGE.min || days > RETENTION_RANGE.max) {
			return null;
		}

		patch["retentionDays"] = days;
	}

	return patch;
}
