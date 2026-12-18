"use client";

import { Suspense, type ReactNode } from "react";
import { AuthGuard } from "@mailflare/plugin-sdk/host/components/auth/auth-guard";
import { AssistantOpenContext } from "@mailflare/plugin-sdk/host/components/agent/assistant-open-state";
import { useAssistantPanel } from "@mailflare/plugin-sdk/host/components/agent/use-assistant-panel";
import { ComposeProvider } from "@mailflare/plugin-sdk/host/components/compose/compose-context";
import { FloatingComposer } from "@mailflare/plugin-sdk/host/components/compose/floating-composer";
import { LicenseIndicator } from "@mailflare/plugin-sdk/host/components/license-indicator";
import { MailSearchProvider } from "@mailflare/plugin-sdk/host/components/mail-search/mail-search-context";
import { MailboxProvider } from "@mailflare/plugin-sdk/host/components/mailbox-provider";
import { MailboxSelector } from "@mailflare/plugin-sdk/host/components/mailbox-selector";
import { RouteTitle } from "@mailflare/plugin-sdk/host/components/route-title";
import { SettingsModal } from "@mailflare/plugin-sdk/host/components/settings/settings-modal";
import { ShortcutsProvider } from "@mailflare/plugin-sdk/host/components/shortcuts";
import { SidebarAside, MobileMenuButton } from "@mailflare/plugin-sdk/host/components/sidebar-aside";
import { SidebarHeader } from "@mailflare/plugin-sdk/host/components/sidebar-header";
import { SidebarResizeBoundary } from "@mailflare/plugin-sdk/host/components/sidebar-resize-boundary";
import { SidebarProvider, useSidebar } from "@mailflare/plugin-sdk/host/components/sidebar-state";
import { SkipToContent } from "@mailflare/plugin-sdk/host/components/skip-to-content";
import { AppPageGate } from "@mailflare/plugin-sdk/host/plugins/app-page-gate";
import { EmailLogNav } from "./email-log-nav";

function EmailLogFrame({ children }: { children: ReactNode }) {
	const { mobile, toggle } = useSidebar();
	const assistant = useAssistantPanel();

	return (
		<div className="safe-area grid h-dvh grid-cols-[minmax(0,1fr)] overflow-hidden bg-[#f6f8fc] transition-[grid-template-columns] md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]" style={{ transitionDuration: "var(--sidebar-transition-duration)" }}>
			<SkipToContent />
			<SidebarAside>
				<div className="flex h-full min-h-0 flex-col">
					<div className="shrink-0 px-3 pt-4"><SidebarHeader href="/inbox" /></div>
					<Suspense fallback={null}><EmailLogNav onNavigate={mobile ? toggle : undefined} /></Suspense>
				</div>
				<SidebarResizeBoundary />
			</SidebarAside>
			<div className="flex min-h-0 min-w-0 flex-col">
				<header className="flex h-16 w-full shrink-0 items-center gap-3 pr-4 text-sm">
					<MobileMenuButton className="ml-2" />
					<div id="email-log-header-slot" className="flex min-w-0 flex-1 items-center" />
					<LicenseIndicator />
					<div className="flex shrink-0 items-center gap-1">
						<Suspense fallback={null}><SettingsModal /></Suspense>
						{assistant.button}
						<MailboxSelector />
					</div>
				</header>
				<div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
					<AssistantOpenContext.Provider value={assistant.visible}>
						<main id="main-content" tabIndex={-1} className="min-h-0 min-w-0 flex-1 overflow-hidden focus:outline-none md:pr-4" aria-hidden={assistant.covering} inert={assistant.covering}>
							<AppPageGate app="app-email-log">{children}</AppPageGate>
						</main>
					</AssistantOpenContext.Provider>
					{assistant.panel}
				</div>
			</div>
			<FloatingComposer />
		</div>
	);
}

export default function EmailLogLayout({ children }: { children: ReactNode }) {
	return (
		<AuthGuard>
			<SidebarProvider mobileOverlay>
				<MailboxProvider>
					<ComposeProvider>
						<MailSearchProvider>
							<ShortcutsProvider>
								<RouteTitle />
								<EmailLogFrame>{children}</EmailLogFrame>
							</ShortcutsProvider>
						</MailSearchProvider>
					</ComposeProvider>
				</MailboxProvider>
			</SidebarProvider>
		</AuthGuard>
	);
}
