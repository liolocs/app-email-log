"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, EmptyState, Input, Label, PageHeader, Select, SkeletonRows, Table, apiFetch, cn, translate, useLanguage } from "@mailflare/plugin-sdk/ui";
import strings from "../../strings.json";

interface MessageRow {
	messageId: string;
	recipient: string;
	sender: string;
	subject: string;
	domain: string;
	status: string;
	smtpCode: string | null;
	reason: string | null;
	updatedAt: string;
}

interface PullState {
	lastPullAt: string | null;
	lastError: string | null;
	backlog: number;
}

interface SettingsView {
	accountId: string;
	queueId: string;
	retentionDays: number;
	hasToken: boolean;
}

interface EmailLogResponse {
	settings: SettingsView;
	messages: MessageRow[];
	total: number;
	page: number;
	pageSize: number;
	domains: string[];
	state: PullState;
}

const STATUSES = ["delivered", "deferred", "bounced", "failed", "rejected", "complained"] as const;
const SEARCH_DEBOUNCE_MS = 300;

const STATUS_TONE: Record<string, string> = {
	delivered: "bg-green-600/10 text-green-800",
	deferred: "bg-warning-tint text-warning",
	bounced: "bg-danger-tint text-danger-strong",
	failed: "bg-danger-tint text-danger-strong",
	rejected: "bg-danger-tint text-danger-strong",
	complained: "bg-danger-tint text-danger-strong",
};

function SettingsForm({ settings, t, onSaved }: { settings: SettingsView; t: (key: string) => string; onSaved: () => void }) {
	const [accountId, setAccountId] = useState(settings.accountId);
	const [queueId, setQueueId] = useState(settings.queueId);
	const [apiToken, setApiToken] = useState("");
	const [retentionDays, setRetentionDays] = useState(String(settings.retentionDays));
	const [outcome, setOutcome] = useState<"saved" | "invalid" | null>(null);

	const save = async () => {
		const response = await apiFetch("/api/plugins/app-email-log/settings", {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ accountId, queueId, apiToken, retentionDays: Number(retentionDays) }),
		});

		setOutcome(response.ok ? "saved" : "invalid");

		if (response.ok) {
			setApiToken("");
			onSaved();
		}
	};

	return (
		<form
			className="flex flex-col gap-4 rounded-3xl bg-surface p-6"
			onSubmit={(event) => {
				event.preventDefault();
				void save();
			}}
		>
			<div>
				<h2 className="text-base font-medium text-fg">{t("settings.title")}</h2>
				<p className="mt-1 text-sm text-fg-muted">{t("settings.description")}</p>
			</div>
			<div className="grid gap-4 md:grid-cols-2">
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-account">{t("settings.accountId")}</Label>
					<Input id="email-log-account" value={accountId} onChange={(event) => setAccountId(event.target.value)} autoComplete="off" />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-queue">{t("settings.queueId")}</Label>
					<Input id="email-log-queue" value={queueId} onChange={(event) => setQueueId(event.target.value)} autoComplete="off" />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-token">{t("settings.apiToken")}</Label>
					<Input id="email-log-token" type="password" value={apiToken} placeholder={settings.hasToken ? t("settings.apiTokenSet") : ""} onChange={(event) => setApiToken(event.target.value)} autoComplete="off" />
				</div>
				<div className="flex flex-col gap-1.5">
					<Label htmlFor="email-log-retention">{t("settings.retentionDays")}</Label>
					<Input id="email-log-retention" type="number" min={7} max={730} value={retentionDays} onChange={(event) => setRetentionDays(event.target.value)} />
				</div>
			</div>
			{outcome === "invalid" && <Alert tone="danger" role="alert">{t("settings.invalid")}</Alert>}
			{outcome === "saved" && <Alert tone="success" role="status">{t("settings.saved")}</Alert>}
			<div>
				<Button type="submit">{t("settings.save")}</Button>
			</div>
		</form>
	);
}

function useDebounced<Value>(value: Value, delayMs: number): Value {
	const [debounced, setDebounced] = useState(value);

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delayMs);

		return () => clearTimeout(timer);
	}, [value, delayMs]);

	return debounced;
}

export default function EmailLogPage() {
	const { locale } = useLanguage();
	const t = useCallback((key: string, values?: Record<string, string | number>) => translate(strings, locale, key, values), [locale]);
	const [status, setStatus] = useState("");
	const [domain, setDomain] = useState("");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [data, setData] = useState<EmailLogResponse | null>(null);
	const [failed, setFailed] = useState(false);
	const [showSettings, setShowSettings] = useState(false);
	const [reloadCount, setReloadCount] = useState(0);
	const debouncedSearch = useDebounced(search, SEARCH_DEBOUNCE_MS);

	useEffect(() => {
		let active = true;
		const query = new URLSearchParams({ status, domain, search: debouncedSearch, page: String(page) });

		apiFetch(`/api/plugins/app-email-log/emails?${query}`, { cache: "no-store" })
			.then(async (response) => {
				if (!response.ok) throw new Error(String(response.status));
				const body = (await response.json()) as EmailLogResponse;

				if (active) {
					setData(body);
					setFailed(false);
				}
			})
			.catch(() => active && setFailed(true));

		return () => {
			active = false;
		};
	}, [status, domain, debouncedSearch, page, reloadCount]);

	const pages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;
	const resetPage = <Value,>(setter: (value: Value) => void) => (value: Value) => {
		setter(value);
		setPage(1);
	};

	return (
		<div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
			<div className="flex items-start justify-between gap-4">
				<PageHeader title={t("title")} description={t("description")} />
				<Button variant="outline" onClick={() => setShowSettings((open) => !open)}>{t("settings.open")}</Button>
			</div>
			{data && (showSettings || !data.settings.hasToken || !data.settings.queueId || !data.settings.accountId) && (
				<SettingsForm key={reloadCount} settings={data.settings} t={t} onSaved={() => setReloadCount((count) => count + 1)} />
			)}
			{data?.state.lastError && <Alert tone="danger" role="alert">{t("pull.error", { message: data.state.lastError })}</Alert>}
			{failed && <Alert tone="danger" role="alert">{t("loadError")}</Alert>}
			<div className="flex flex-wrap items-end gap-3">
				<Input className="max-w-xs" placeholder={t("filter.search")} aria-label={t("filter.search")} value={search} onChange={(event) => resetPage(setSearch)(event.target.value)} />
				<Select aria-label={t("filter.status")} value={status} onChange={(event) => resetPage(setStatus)(event.target.value)} containerClassName="w-48">
					<option value="">{t("filter.status")}: {t("filter.all")}</option>
					{STATUSES.map((value) => <option key={value} value={value}>{t(`status.${value}`)}</option>)}
				</Select>
				<Select aria-label={t("filter.domain")} value={domain} onChange={(event) => resetPage(setDomain)(event.target.value)} containerClassName="w-56">
					<option value="">{t("filter.domain")}: {t("filter.all")}</option>
					{data?.domains.map((value) => <option key={value} value={value}>{value}</option>)}
				</Select>
				<p className="ml-auto text-xs text-fg-muted">
					{data?.state.lastPullAt ? t("pull.last", { date: new Date(data.state.lastPullAt).toLocaleString(locale) }) : t("pull.never")}
					{data && data.state.backlog > 0 ? ` · ${t("pull.backlog", { count: data.state.backlog })}` : ""}
				</p>
			</div>
			{!data && !failed && <SkeletonRows />}
			{data && data.messages.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
			{data && data.messages.length > 0 && (
				<Table>
					<thead>
						<tr>
							<th>{t("column.time")}</th>
							<th>{t("column.status")}</th>
							<th>{t("column.recipient")}</th>
							<th>{t("column.subject")}</th>
							<th>{t("column.sender")}</th>
							<th>{t("column.detail")}</th>
						</tr>
					</thead>
					<tbody>
						{data.messages.map((message) => (
							<tr key={`${message.messageId}|${message.recipient}`}>
								<td className="whitespace-nowrap">{new Date(message.updatedAt).toLocaleString(locale)}</td>
								<td><Badge variant="outline" className={cn(STATUS_TONE[message.status])}>{t(`status.${message.status}`)}</Badge></td>
								<td className="break-all">{message.recipient}</td>
								<td className="max-w-xs truncate" title={message.subject}>{message.subject}</td>
								<td className="break-all">{message.sender}</td>
								<td className="max-w-xs truncate text-fg-muted" title={message.reason ?? undefined}>{[message.smtpCode, message.reason].filter(Boolean).join(" · ")}</td>
							</tr>
						))}
					</tbody>
				</Table>
			)}
			{data && pages > 1 && (
				<div className="flex items-center justify-end gap-3 text-sm text-fg-muted">
					<Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("previous")}</Button>
					<span>{t("page", { page, pages })}</span>
					<Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t("next")}</Button>
				</div>
			)}
		</div>
	);
}
