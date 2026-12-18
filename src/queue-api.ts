export interface QueueAccess {
	accountId: string;
	queueId: string;
	apiToken: string;
}

export interface PulledMessage {
	leaseId: string;
	body: unknown;
}

export interface PullResult {
	messages: PulledMessage[];
	backlog: number;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

interface QueuesEnvelope {
	success?: boolean;
	errors?: { code?: number; message?: string }[];
	result?: {
		message_backlog_count?: number;
		messages?: { body?: unknown; lease_id?: string }[];
	} | null;
}

const API_ROOT = "https://api.cloudflare.com/client/v4";
const RETRY_DELAY_SECONDS = 60;

const readText = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export function readQueueAccess(settings: Record<string, unknown>): QueueAccess | null {
	const accountId = readText(settings["accountId"]);
	const queueId = readText(settings["queueId"]);
	const apiToken = readText(settings["apiToken"]);

	return accountId && queueId && apiToken ? { accountId, queueId, apiToken } : null;
}

async function callQueues({
	access,
	action,
	body,
	fetchImpl,
}: {
	access: QueueAccess;
	action: "pull" | "ack";
	body: unknown;
	fetchImpl: FetchLike;
}): Promise<QueuesEnvelope> {
	const response = await fetchImpl(`${API_ROOT}/accounts/${access.accountId}/queues/${access.queueId}/messages/${action}`, {
		method: "POST",
		headers: { Authorization: `Bearer ${access.apiToken}`, "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	const envelope = (await response.json().catch(() => null)) as QueuesEnvelope | null;

	if (!response.ok || envelope?.success === false) {
		const reason = envelope?.errors?.[0]?.message ?? `HTTP ${response.status}`;

		throw new Error(`Cloudflare Queues ${action} failed: ${reason}`);
	}

	return envelope ?? {};
}

export async function pullMessages({
	access,
	batchSize,
	visibilityTimeoutMs,
	fetchImpl,
}: {
	access: QueueAccess;
	batchSize: number;
	visibilityTimeoutMs: number;
	fetchImpl: FetchLike;
}): Promise<PullResult> {
	const envelope = await callQueues({
		access,
		action: "pull",
		body: { batch_size: batchSize, visibility_timeout_ms: visibilityTimeoutMs },
		fetchImpl,
	});
	const messages = (envelope.result?.messages ?? []).flatMap((message) =>
		message.lease_id ? [{ leaseId: message.lease_id, body: message.body }] : [],
	);

	return { messages, backlog: envelope.result?.message_backlog_count ?? 0 };
}

export async function acknowledgeMessages({
	access,
	acknowledgedLeaseIds,
	retriedLeaseIds,
	fetchImpl,
}: {
	access: QueueAccess;
	acknowledgedLeaseIds: string[];
	retriedLeaseIds: string[];
	fetchImpl: FetchLike;
}): Promise<void> {
	if (acknowledgedLeaseIds.length === 0 && retriedLeaseIds.length === 0) {
		return;
	}

	await callQueues({
		access,
		action: "ack",
		body: {
			acks: acknowledgedLeaseIds.map((leaseId) => ({ lease_id: leaseId })),
			retries: retriedLeaseIds.map((leaseId) => ({ lease_id: leaseId, delay_seconds: RETRY_DELAY_SECONDS })),
		},
		fetchImpl,
	});
}
