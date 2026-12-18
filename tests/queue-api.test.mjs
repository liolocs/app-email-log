import assert from "node:assert/strict";
import test from "node:test";
import { acknowledgeMessages, pullMessages, readQueueAccess } from "../src/queue-api.ts";
import { readRetentionDays } from "../src/settings.ts";

const access = { accountId: "acct", queueId: "queue", apiToken: "secret-token" };

function fakeFetch(responses) {
	const calls = [];
	const fetchImpl = async (url, init) => {
		calls.push({ url, init, body: JSON.parse(init.body) });
		const next = responses.shift();

		return new Response(JSON.stringify(next.body), { status: next.status ?? 200 });
	};

	return { fetchImpl, calls };
}

test("queue access needs all three settings", () => {
	assert.deepEqual(readQueueAccess({ accountId: " a ", queueId: "q", apiToken: "t" }), { accountId: "a", queueId: "q", apiToken: "t" });
	assert.equal(readQueueAccess({ accountId: "a", queueId: "q" }), null);
	assert.equal(readQueueAccess({}), null);
});

test("retention defaults to 90 days and stays within bounds", () => {
	assert.equal(readRetentionDays({}), 90);
	assert.equal(readRetentionDays({ retentionDays: 1 }), 7);
	assert.equal(readRetentionDays({ retentionDays: 99999 }), 730);
	assert.equal(readRetentionDays({ retentionDays: 30 }), 30);
});

test("a pull sends the batch size and returns the leases and backlog", async () => {
	const { fetchImpl, calls } = fakeFetch([
		{ body: { success: true, result: { message_backlog_count: 7, messages: [{ body: "x", lease_id: "l1" }, { body: "y" }] } } },
	]);
	const result = await pullMessages({ access, batchSize: 100, visibilityTimeoutMs: 60000, fetchImpl });

	assert.equal(calls[0].url, "https://api.cloudflare.com/client/v4/accounts/acct/queues/queue/messages/pull");
	assert.equal(calls[0].init.headers.Authorization, "Bearer secret-token");
	assert.deepEqual(calls[0].body, { batch_size: 100, visibility_timeout_ms: 60000 });
	assert.deepEqual(result, { messages: [{ leaseId: "l1", body: "x" }], backlog: 7 });
});

test("a failed pull throws with Cloudflare's message", async () => {
	const { fetchImpl } = fakeFetch([{ status: 409, body: { success: false, errors: [{ message: "queue_delivery_paused" }] } }]);

	await assert.rejects(pullMessages({ access, batchSize: 5, visibilityTimeoutMs: 1000, fetchImpl }), /queue_delivery_paused/);
});

test("acknowledging sends acks and delayed retries, and skips an empty call", async () => {
	const { fetchImpl, calls } = fakeFetch([{ body: { success: true } }]);

	await acknowledgeMessages({ access, acknowledgedLeaseIds: ["a"], retriedLeaseIds: ["b"], fetchImpl });
	await acknowledgeMessages({ access, acknowledgedLeaseIds: [], retriedLeaseIds: [], fetchImpl });

	assert.equal(calls.length, 1);
	assert.deepEqual(calls[0].body, { acks: [{ lease_id: "a" }], retries: [{ lease_id: "b", delay_seconds: 60 }] });
});
