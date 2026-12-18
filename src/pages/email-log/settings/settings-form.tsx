"use client";

import { useState } from "react";
import { Alert, Button, Input, Label, apiFetch } from "@mailflare/plugin-sdk/ui";
import type { SettingsView } from "../../types";
import { useStrings } from "../../use-strings";

export function SettingsForm({ settings, onSaved }: { settings: SettingsView; onSaved: () => void }) {
	const { t } = useStrings();
	const [accountId, setAccountId] = useState(settings.accountId);
	const [queueId, setQueueId] = useState(settings.queueId);
	const [apiToken, setApiToken] = useState("");
	const [retentionDays, setRetentionDays] = useState(String(settings.retentionDays));
	const [outcome, setOutcome] = useState<"saved" | "invalid" | null>(null);
	const [saving, setSaving] = useState(false);

	const save = async () => {
		setSaving(true);

		const response = await apiFetch("/api/plugins/app-email-log/settings", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ accountId, queueId, apiToken, retentionDays: Number(retentionDays) }),
		}).catch(() => null);

		setSaving(false);
		setOutcome(response?.ok ? "saved" : "invalid");

		if (response?.ok) {
			setApiToken("");
			onSaved();
		}
	};

	return (
		<form
			className="flex max-w-2xl flex-col gap-5"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<div className="grid gap-4 md:grid-cols-2">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-account">{t("settings.accountId")}</Label>
					<Input id="email-log-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} autoComplete="off" spellCheck={false} />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-queue">{t("settings.queueId")}</Label>
					<Input id="email-log-queue" value={queueId} onChange={(event) => setQueueId(event.target.value)} autoComplete="off" spellCheck={false} />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-token">{t("settings.apiToken")}</Label>
					<Input id="email-log-token" type="password" value={apiToken} placeholder={settings.hasToken ? t("settings.apiTokenSet") : ""} onChange={(event) => setApiToken(event.target.value)} autoComplete="new-password" />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-retention">{t("settings.retentionDays")}</Label>
					<Input id="email-log-retention" type="number" min={7} max={730} value={retentionDays} onChange={(event) => setRetentionDays(event.target.value)} />
				</div>
			</div>
			{outcome === "invalid" && <Alert tone="danger" role="alert">{t("settings.invalid")}</Alert>}
			{outcome === "saved" && <Alert tone="success" role="status">{t("settings.saved")}</Alert>}
			<div>
				<Button type="submit" disabled={saving}>{t("settings.save")}</Button>
			</div>
		</form>
	);
}
