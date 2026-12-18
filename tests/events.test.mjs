import assert from "node:assert/strict";
import test from "node:test";
import { decodeQueueBody, messageKey, parseEmailEvent, shouldApplyEvent } from "../src/events.ts";

const NOW_SECONDS = 1_800_000_000;

const bouncedEvent = {
	type: "cf.email.sending.message.bounced",
	source: { type: "email.sending", zoneId: "zone", domain: "Send.Example.com" },
	payload: {
		eventId: "evt-1",
		messageId: "msg-1",
		sender: "orders@example.com",
		recipient: "Buyer@Example.net",
		subject: "Your video",
		terminal: true,
		delivery: { status: "bounced", smtpStatusCode: "550", smtpResponse: "550 5.1.1 User unknown" },
		bounce: { type: "hard", classification: "permanent_failure", reason: "550 5.1.1 User unknown" },
	},
	metadata: { eventTimestamp: "2026-06-01T02:48:57.132Z" },
};

test("a bounce event becomes a log event", () => {
	const event = parseEmailEvent(bouncedEvent, NOW_SECONDS);

	assert.equal(event.eventId, "evt-1");
	assert.equal(event.type, "bounced");
	assert.equal(event.domain, "send.example.com");
	assert.equal(event.bounceType, "hard");
	assert.equal(event.smtpCode, "550");
	assert.equal(event.reason, "550 5.1.1 User unknown");
	assert.equal(event.occurredAt, Math.floor(Date.parse("2026-06-01T02:48:57.132Z") / 1000));
	assert.equal(event.terminal, true);
});

test("a deferred event without a terminal flag is not final", () => {
	const raw = { ...bouncedEvent, type: "cf.email.sending.message.deferred", payload: { ...bouncedEvent.payload, terminal: undefined } };

	assert.equal(parseEmailEvent(raw, NOW_SECONDS).terminal, false);
});

test("events from other sources or without a recipient are ignored", () => {
	assert.equal(parseEmailEvent({ ...bouncedEvent, type: "cf.r2.bucket.created" }, NOW_SECONDS), null);
	assert.equal(parseEmailEvent({ ...bouncedEvent, payload: { messageId: "m" } }, NOW_SECONDS), null);
	assert.equal(parseEmailEvent("not an object", NOW_SECONDS), null);
});

test("a missing event id is replaced by a stable one", () => {
	const raw = { ...bouncedEvent, payload: { ...bouncedEvent.payload, eventId: undefined } };

	assert.equal(parseEmailEvent(raw, NOW_SECONDS).eventId, parseEmailEvent(raw, NOW_SECONDS).eventId);
});

test("queue bodies decode from an object, a JSON string and base64", () => {
	const json = JSON.stringify(bouncedEvent);
	const base64 = Buffer.from(json, "utf8").toString("base64");

	assert.deepEqual(decodeQueueBody(bouncedEvent), bouncedEvent);
	assert.deepEqual(decodeQueueBody(json), bouncedEvent);
	assert.deepEqual(decodeQueueBody(base64), bouncedEvent);
	assert.equal(decodeQueueBody("%%%"), null);
	assert.equal(decodeQueueBody(42), null);
});

test("the message key ignores the recipient's case", () => {
	assert.equal(messageKey({ messageId: "m", recipient: "A@B.com" }), messageKey({ messageId: "m", recipient: "a@b.com" }));
});

test("a retry notice never replaces a final outcome", () => {
	const deferred = { ...parseEmailEvent(bouncedEvent, NOW_SECONDS), type: "deferred", terminal: false, occurredAt: 200 };

	assert.equal(shouldApplyEvent({ current: { terminal: true, updatedAt: 100 }, event: deferred }), false);
	assert.equal(shouldApplyEvent({ current: { terminal: false, updatedAt: 100 }, event: deferred }), true);
});

test("the later final outcome wins and older events are dropped", () => {
	const event = { ...parseEmailEvent(bouncedEvent, NOW_SECONDS), occurredAt: 300 };

	assert.equal(shouldApplyEvent({ current: { terminal: true, updatedAt: 200 }, event }), true);
	assert.equal(shouldApplyEvent({ current: { terminal: true, updatedAt: 400 }, event }), false);
	assert.equal(shouldApplyEvent({ current: null, event }), true);
});
