import assert from "node:assert/strict";
import test from "node:test";
import { buildSettingsPatch, readSettingsView } from "../src/settings.ts";

const ACCOUNT_ID = "f9f79265f388666de8122cfb508d7776";
const QUEUE_ID = "1ad27d24c83de78953da635dc2ea208f";
const TOKEN = "abcdefghijklmnopqrstuvwxyz0123456789_-AB";

test("valid settings become a patch", () => {
	assert.deepEqual(buildSettingsPatch({ accountId: ` ${ACCOUNT_ID} `, queueId: QUEUE_ID, apiToken: TOKEN, retentionDays: 30 }), {
		accountId: ACCOUNT_ID,
		queueId: QUEUE_ID,
		apiToken: TOKEN,
		retentionDays: 30,
	});
});

test("an empty API token leaves the stored token alone", () => {
	const patch = buildSettingsPatch({ accountId: ACCOUNT_ID, queueId: QUEUE_ID, apiToken: "", retentionDays: 90 });

	assert.equal("apiToken" in patch, false);
});

test("ids that could change the request path are refused", () => {
	assert.equal(buildSettingsPatch({ accountId: "../../zones", queueId: QUEUE_ID }), null);
	assert.equal(buildSettingsPatch({ accountId: ACCOUNT_ID, queueId: `${QUEUE_ID}/messages` }), null);
});

test("a token with spaces or a retention outside 7 to 730 days is refused", () => {
	assert.equal(buildSettingsPatch({ apiToken: "has spaces in it, not a token" }), null);
	assert.equal(buildSettingsPatch({ retentionDays: 3 }), null);
	assert.equal(buildSettingsPatch({ retentionDays: 1000 }), null);
	assert.equal(buildSettingsPatch({ retentionDays: 12.5 }), null);
	assert.equal(buildSettingsPatch("nope"), null);
});

test("the settings view never contains the token", () => {
	const view = readSettingsView({ accountId: ACCOUNT_ID, queueId: QUEUE_ID, apiToken: TOKEN });

	assert.equal(view.hasToken, true);
	assert.equal(JSON.stringify(view).includes(TOKEN), false);
	assert.equal(readSettingsView({}).hasToken, false);
	assert.equal(readSettingsView({}).retentionDays, 90);
});
