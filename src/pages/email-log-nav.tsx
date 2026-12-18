"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import clsx from "clsx";
import { AlertTriangle, Ban, CheckCircle2, Clock, List, Settings, ShieldAlert, XCircle } from "@mailflare/plugin-sdk/host/components/icons";
import { PoweredBy } from "@mailflare/plugin-sdk/host/components/sidebar-footer";
import { useSidebar } from "@mailflare/plugin-sdk/host/components/sidebar-state";
import { useStrings } from "./use-strings";

const LIST_PATH = "/email-log";
const SETTINGS_PATH = "/email-log/settings";

const STATUS_VIEWS = [
	{ status: "", labelKey: "nav.all", icon: List },
	{ status: "delivered", labelKey: "status.delivered", icon: CheckCircle2 },
	{ status: "deferred", labelKey: "status.deferred", icon: Clock },
	{ status: "bounced", labelKey: "status.bounced", icon: AlertTriangle },
	{ status: "failed", labelKey: "status.failed", icon: XCircle },
	{ status: "rejected", labelKey: "status.rejected", icon: Ban },
	{ status: "complained", labelKey: "status.complained", icon: ShieldAlert },
];

const itemClassName = ({ compact, active }: { compact: boolean; active: boolean }) =>
	clsx("flex h-10 items-center gap-3 rounded-full text-sm", compact ? "w-10 justify-center" : "px-4", active ? "bg-blue-100 font-medium text-blue-900" : "text-neutral-700 hover:bg-neutral-200/60");

export function EmailLogNav({ onNavigate }: { onNavigate?: () => void }) {
	const { t } = useStrings();
	const { minimal, mobile } = useSidebar();
	const pathname = usePathname();
	const activeStatus = useSearchParams().get("status") ?? "";
	const compact = minimal && !mobile;

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="min-h-0 flex-1 overflow-y-auto px-3 pt-1">
				<nav aria-label={t("title")} className="space-y-0.5">
					{STATUS_VIEWS.map(({ status, labelKey, icon: Icon }) => {
						const label = t(labelKey);

						return (
							<Link
								key={labelKey}
								href={status ? `${LIST_PATH}?status=${status}` : LIST_PATH}
								onClick={onNavigate}
								aria-current={pathname === LIST_PATH && activeStatus === status ? "page" : undefined}
								title={compact ? label : undefined}
								className={itemClassName({ compact, active: pathname === LIST_PATH && activeStatus === status })}
							>
								<Icon size={16} />{!compact && label}
							</Link>
						);
					})}
					<div className="my-2 border-t border-neutral-200/70" />
					<Link
						href={SETTINGS_PATH}
						onClick={onNavigate}
						aria-current={pathname === SETTINGS_PATH ? "page" : undefined}
						title={compact ? t("nav.settings") : undefined}
						className={itemClassName({ compact, active: pathname === SETTINGS_PATH })}
					>
						<Settings size={16} />{!compact && t("nav.settings")}
					</Link>
				</nav>
			</div>
			{!compact && (
				<div className="shrink-0 border-t border-neutral-200/70 px-4 py-3">
					<PoweredBy className="" />
				</div>
			)}
		</div>
	);
}
