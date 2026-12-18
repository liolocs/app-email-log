import type { PluginContext } from "@mailflare/plugin-sdk";
import { decodeQueueBody, parseEmailEvent } from "./events";
import { acknowledgeMessages, pullMessages, readQueueAccess, type PulledMessage, type QueueAccess } from "./queue-api";
import { readRetentionDays } from "./settings";
import { purgeOlderThan, recordEvent, writePullState } from "./service";

const BATCH_SIZE = 100;
const MAX_BATCHES_PER_RUN = 20;
const TIME_BUDGET_MS = 20_000;
const VISIBILITY_TIMEOUT_MS = 60_000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const NOT_CONFIGURED_MESSAGE = "Add the Cloudflare account ID, queue ID and API token in Admin → System → Email log.";

interface BatchOutcome {
	acknowledgedLeaseIds: string[];
	retriedLeaseIds: string[];
	stored: number;
}

async function storeBatch(ctx: PluginContext, messages: PulledMessage[]): Promise<BatchOutcome> {
	const outcome: BatchOutcome = { acknowledgedLeaseIds: [], retriedLeaseIds: [], stored: 0 };
	const nowSeconds = Math.floor(Date.now() / 1000);

	for (const message of messages) {
		const event = parseEmailEvent(decodeQueueBody(message.body), nowSeconds);

		if (!event) {
			outcome.acknowledgedLeaseIds.push(message.leaseId);
			continue;
		}

		try {
			const isNew = await recordEvent(ctx, event);

			outcome.acknowledgedLeaseIds.push(message.leaseId);
			outcome.stored += isNew ? 1 : 0;
		} catch (error) {
			ctx.log("Storing an email event failed; it will be retried", error);
			outcome.retriedLeaseIds.push(message.leaseId);
		}
	}

	return outcome;
}

async function drainQueue(ctx: PluginContext, access: QueueAccess): Promise<{ stored: number; backlog: number }> {
	const fetchImpl = ctx.http!.fetch;
	const startedAt = Date.now();
	let stored = 0;
	let backlog = 0;

	for (let batch = 0; batch < MAX_BATCHES_PER_RUN && Date.now() - startedAt < TIME_BUDGET_MS; batch += 1) {
		const pulled = await pullMessages({ access, batchSize: BATCH_SIZE, visibilityTimeoutMs: VISIBILITY_TIMEOUT_MS, fetchImpl });

		backlog = pulled.backlog;

		if (pulled.messages.length === 0) {
			break;
		}

		const outcome = await storeBatch(ctx, pulled.messages);

		await acknowledgeMessages({ access, ...outcome, fetchImpl });
		stored += outcome.stored;
	}

	return { stored, backlog };
}

export async function runPull(ctx: PluginContext): Promise<void> {
	const settings = await ctx.settings!.get();
	const access = readQueueAccess(settings);

	if (!access) {
		await writePullState(ctx, { error: NOT_CONFIGURED_MESSAGE });

		return;
	}

	try {
		const { stored, backlog } = await drainQueue(ctx, access);

		await writePullState(ctx, { error: null, backlog, storedNow: stored });
	} catch (error) {
		await writePullState(ctx, { error: error instanceof Error ? error.message : "Pulling from the queue failed" });
	}
}

export async function runPurge(ctx: PluginContext): Promise<void> {
	const retentionDays = readRetentionDays(await ctx.settings!.get());

	await purgeOlderThan(ctx, new Date(Date.now() - retentionDays * MS_PER_DAY));
}
