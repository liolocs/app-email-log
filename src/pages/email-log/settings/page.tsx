"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, SkeletonRows, apiFetch } from "@mailflare/plugin-sdk/ui";
import type { SettingsResponse } from "../../types";
import { useStrings } from "../../use-strings";
import { SettingsForm } from "./settings-form";

export default function EmailLogSettingsPage() {
	const { t, locale } = useStrings();
	const [data, setData] = useState<SettingsResponse | null>(null);
	const [failed, setFailed] = useState(false);
	const [reloadCount, setReloadCount] = useState(0);
	const reload = useCallback(() => setReloadCount((count) => count + 1), []);

	useEffect(() => {
		let active = true;

		apiFetch("/api/plugins/app-email-log/settings", { cache: "no-store" })
			.then(async (response) => {
				if (!response.ok) throw new Error(String(response.status));
				const body = (await response.json()) as SettingsResponse;

				if (active) {
					setData(body);
					setFailed(false);
				}
			})
			.catch(() => active && setFailed(true));

		return () => {
			active = false;
		};
	}, [reloadCount]);

	return (
		<div className="flex h-full min-h-0 flex-col rounded-t-3xl bg-white">
			<div className="flex min-h-[4.25rem] shrink-0 items-center border-b border-neutral-200 px-5 py-3">
				<h1 className="text-xl font-normal text-neutral-800 max-md:text-lg">{t("nav.settings")}</h1>
			</div>
			<div className="min-h-0 flex-1 overflow-y-auto p-5">
				<div className="mb-6 max-w-2xl">
					<h2 className="text-base font-medium text-neutral-900">{t("settings.title")}</h2>
					<p className="mt-1 text-sm text-neutral-600">{t("settings.description")}</p>
					{data && (
						<p className="mt-2 text-xs text-neutral-500">
							{data.state.lastPullAt ? t("pull.last", { date: new Date(data.state.lastPullAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) }) : t("pull.never")}
						</p>
					)}
				</div>
				{failed && <Alert tone="danger" role="alert" className="mb-4 max-w-2xl">{t("loadError")}</Alert>}
				{data?.state.lastError && <Alert tone="danger" role="alert" className="mb-4 max-w-2xl">{t("pull.error", { message: data.state.lastError })}</Alert>}
				{!data && !failed && <SkeletonRows />}
				{data && <SettingsForm key={reloadCount} settings={data.settings} onSaved={reload} />}
			</div>
		</div>
	);
}
