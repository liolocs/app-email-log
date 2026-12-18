import type { PluginRoute } from "@mailflare/plugin-sdk";
import { buildSettingsPatch, readSettingsView } from "./settings";
import { listDomains, listMessages, readPullState } from "./service";

const PAGE_SIZE = 50;

const listEmails: PluginRoute = {
	method: "GET",
	path: "emails",
	permission: "primary",
	handler: async ({ request }, ctx) => {
		const query = new URL(request.url).searchParams;
		const page = Math.max(Number(query.get("page") ?? 1) || 1, 1);
		const [{ messages, total }, domains, state, settings] = await Promise.all([
			listMessages(ctx, {
				status: query.get("status") ?? "",
				domain: query.get("domain") ?? "",
				search: (query.get("search") ?? "").trim(),
				limit: PAGE_SIZE,
				offset: (page - 1) * PAGE_SIZE,
			}),
			listDomains(ctx),
			readPullState(ctx),
			ctx.settings!.get(),
		]);

		return Response.json({ messages, total, page, pageSize: PAGE_SIZE, domains, state, settings: readSettingsView(settings) });
	},
};

const readSettings: PluginRoute = {
	method: "GET",
	path: "settings",
	permission: "primary",
	handler: async (_input, ctx) => {
		const [settings, state] = await Promise.all([ctx.settings!.get(), readPullState(ctx)]);

		return Response.json({ settings: readSettingsView(settings), state });
	},
};

const saveSettings: PluginRoute = {
	method: "PUT",
	path: "settings",
	permission: "primary",
	handler: async ({ request }, ctx) => {
		const patch = buildSettingsPatch(await request.json().catch(() => null));

		if (!patch) {
			return Response.json({ error: "Invalid settings" }, { status: 400 });
		}

		await ctx.settings!.set(patch);

		return Response.json({ settings: readSettingsView(await ctx.settings!.get()) });
	},
};

export const routes: PluginRoute[] = [listEmails, readSettings, saveSettings];
