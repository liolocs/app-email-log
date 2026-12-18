"use client";

import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HeaderSearch } from "@mailflare/plugin-sdk/host/components/header-search";
import { Alert, Button, EmptyState, Select, SkeletonRows, apiFetch } from "@mailflare/plugin-sdk/ui";
import { StatusPill } from "../status-pill";
import type { EmailLogResponse } from "../types";
import { useStrings } from "../use-strings";

const SEARCH_DEBOUNCE_MS = 300;
const REFRESH_INTERVAL_MS = 30_000;

const subscribeToHeaderSlot = () => () => undefined;
const readHeaderSlot = () => document.getElementById("email-log-header-slot");
const readServerHeaderSlot = () => null;

function useDebounced<Value>(value: Value, delayMs: number): Value {
	const [debounced, setDebounced] = useState(value);

	useEffect(() => {
		const timer = setTimeout(() => setDebounced(value), delayMs);

		return () => clearTimeout(timer);
	}, [value, delayMs]);

	return debounced;
}

function useRefreshTick(intervalMs: number): number {
	const [tick, setTick] = useState(0);

	useEffect(() => {
		const timer = setInterval(() => {
			if (!document.hidden) setTick((current) => current + 1);
		}, intervalMs);

		return () => clearInterval(timer);
	}, [intervalMs]);

	return tick;
}

function EmailLogList() {
	const { t, locale } = useStrings();
	const router = useRouter();
	const status = useSearchParams().get("status") ?? "";
	const headerTarget = useSyncExternalStore(subscribeToHeaderSlot, readHeaderSlot, readServerHeaderSlot);
	const [domain, setDomain] = useState("");
	const [search, setSearch] = useState("");
	const [page, setPage] = useState(1);
	const [data, setData] = useState<EmailLogResponse | null>(null);
	const [failed, setFailed] = useState(false);
	const debouncedSearch = useDebounced(search, SEARCH_DEBOUNCE_MS);
	const refreshTick = useRefreshTick(REFRESH_INTERVAL_MS);

	useEffect(() => setPage(1), [status, domain, debouncedSearch]);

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
	}, [status, domain, debouncedSearch, page, refreshTick]);

	const pages = data ? Math.max(Math.ceil(data.total / data.pageSize), 1) : 1;
	const notConnected = data !== null && !data.settings.hasToken;
	const formatTime = (iso: string) => new Date(iso).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });

	return (
		<>
			{headerTarget && createPortal(<HeaderSearch value={search} onChange={setSearch} label={t("filter.search")} placeholder={t("filter.search")} formClassName="max-w-2xl" />, headerTarget)}
			<div className="flex h-full min-h-0 flex-col rounded-t-3xl bg-white">
				<div className="flex min-h-[4.25rem] shrink-0 flex-wrap items-center justify-between gap-3 border-b border-neutral-200 px-5 py-3">
					<div className="min-w-0">
						<h1 className="text-xl font-normal text-neutral-800 max-md:text-lg">{status ? t(`status.${status}`) : t("title")}</h1>
						{data && (
							<p className="text-xs text-neutral-500">
								{data.state.lastPullAt ? t("pull.last", { date: formatTime(data.state.lastPullAt) }) : t("pull.never")}
								{data.state.backlog > 0 ? ` · ${t("pull.backlog", { count: data.state.backlog })}` : ""}
							</p>
						)}
					</div>
					{data && data.domains.length > 1 && (
						<Select aria-label={t("filter.domain")} value={domain} onChange={(event) => setDomain(event.target.value)} containerClassName="w-56">
							<option value="">{t("filter.domain")}: {t("filter.all")}</option>
							{data.domains.map((value) => <option key={value} value={value}>{value}</option>)}
						</Select>
					)}
				</div>
				<div className="min-h-0 flex-1 overflow-y-auto">
					{(failed || data?.state.lastError) && (
						<div className="px-5 pt-4">
							<Alert tone="danger" role="alert">{failed ? t("loadError") : t("pull.error", { message: data?.state.lastError ?? "" })}</Alert>
						</div>
					)}
					{notConnected && (
						<div className="px-5 pt-4">
							<Alert tone="warning" role="status">
								{t("setup.prompt")} <Link href="/email-log/settings" className="font-medium underline">{t("setup.link")}</Link>
							</Alert>
						</div>
					)}
					{!data && !failed && <div className="p-5"><SkeletonRows /></div>}
					{data && data.messages.length === 0 && !notConnected && <EmptyState>{t("empty")}</EmptyState>}
					{data && data.messages.length > 0 && (
						<ul className="divide-y divide-neutral-100">
							{data.messages.map((message) => (
								<li key={`${message.messageId}|${message.recipient}`} className="grid grid-cols-[9rem_minmax(0,1fr)_auto] items-center gap-4 px-5 py-3 hover:bg-neutral-50 max-md:grid-cols-[minmax(0,1fr)_auto] max-md:gap-x-3 max-md:gap-y-1">
									<StatusPill status={message.status} />
									<div className="min-w-0 max-md:col-span-2 max-md:row-start-2">
										<p className="truncate text-sm font-medium text-neutral-900">{message.recipient}</p>
										<p className="truncate text-sm text-neutral-600" title={message.subject}>{message.subject || t("noSubject")}</p>
										<p className="truncate text-xs text-neutral-500" title={message.reason ?? undefined}>
											{[message.sender, message.smtpCode, message.reason].filter(Boolean).join(" · ")}
										</p>
									</div>
									<time dateTime={message.updatedAt} className="whitespace-nowrap text-xs text-neutral-500 max-md:row-start-1 max-md:justify-self-end">{formatTime(message.updatedAt)}</time>
								</li>
							))}
						</ul>
					)}
				</div>
				{data && pages > 1 && (
					<div className="flex shrink-0 items-center justify-end gap-3 border-t border-neutral-200 px-5 py-3 text-sm text-neutral-600">
						<Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>{t("previous")}</Button>
						<span>{t("page", { page, pages })}</span>
						<Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>{t("next")}</Button>
					</div>
				)}
			</div>
		</>
	);
}

export default function EmailLogPage() {
	return (
		<Suspense fallback={null}>
			<EmailLogList />
		</Suspense>
	);
}
