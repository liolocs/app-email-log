import { definePlugin } from "@mailflare/plugin-sdk";
import { migrations } from "./migrations";
import { runPull, runPurge } from "./pull";
import { routes } from "./routes";

export default definePlugin({
	id: "app-email-log",
	version: "1.0.1",
	mailflare: ">=0.5.0",
	name: "Email log",
	description: "Every email sent through Cloudflare Email Sending, with its delivery status.",
	capabilities: ["tables", "settings", "http"],
	tables: ["email_log_events", "email_log_messages", "email_log_state"],
	allowedHosts: ["api.cloudflare.com"],
	migrations,
	settingsSchema: {
		accountId: { type: "string", label: "Cloudflare account ID" },
		queueId: { type: "string", label: "Queue ID (the queue that receives the Email Sending events)" },
		apiToken: { type: "secret", label: "API token with Queues Edit" },
		retentionDays: { type: "number", label: "Days to keep the log", default: 90 },
	},
	routes,
	hooks: {
		cron: {
			timeout: 30_000,
			handler: async ({ schedule }, ctx) => {
				if (schedule === "daily") {
					await runPurge(ctx);

					return;
				}

				await runPull(ctx);
			},
		},
	},
});
