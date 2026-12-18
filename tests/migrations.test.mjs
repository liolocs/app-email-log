import assert from "node:assert/strict";
import test from "node:test";
import { migrations } from "../src/migrations.ts";

const TABLES = ["email_log_messages", "email_log_events", "email_log_state"];
const DIALECTS = ["sqlite", "postgres", "mysql"];

test("every dialect creates the same three tables and the same indexes", () => {
	for (const dialect of DIALECTS) {
		const [baseline] = migrations[dialect];
		const created = baseline.statements.filter((statement) => statement.startsWith("CREATE TABLE")).map((statement) => statement.split(/\s+/)[2]);
		const indexes = baseline.statements.filter((statement) => statement.startsWith("CREATE INDEX"));

		assert.equal(baseline.name, "0000_baseline");
		assert.deepEqual(created, TABLES);
		assert.equal(indexes.length, 5);
	}
});

test("columns avoid words MySQL reserves", () => {
	for (const dialect of DIALECTS) {
		const text = migrations[dialect][0].statements.join("\n");

		assert.doesNotMatch(text, /\b(key|value)\s+(text|varchar|longtext)/i);
	}
});

test("MySQL keys are short enough to index and long text columns have no default", () => {
	const text = migrations.mysql[0].statements.join("\n");

	assert.match(text, /message_key varchar\(191\) PRIMARY KEY/);
	assert.doesNotMatch(text, /longtext[^,\n]*DEFAULT/i);
});
