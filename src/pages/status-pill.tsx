import { cn } from "@mailflare/plugin-sdk/ui";
import { useStrings } from "./use-strings";

const TONE_BY_STATUS: Record<string, string> = {
	delivered: "bg-success-tint text-success",
	deferred: "bg-warning-tint text-warning",
	bounced: "bg-danger-tint text-danger-strong",
	failed: "bg-danger-tint text-danger-strong",
	rejected: "bg-danger-tint text-danger-strong",
	complained: "bg-danger-tint text-danger-strong",
};

export function StatusPill({ status }: { status: string }) {
	const { t } = useStrings();

	return (
		<span className={cn("inline-flex w-fit items-center rounded-full px-2.5 py-1 text-xs font-medium", TONE_BY_STATUS[status] ?? "bg-surface-muted text-fg-body")}>
			{t(`status.${status}`)}
		</span>
	);
}
