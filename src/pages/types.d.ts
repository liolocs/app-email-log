export interface MessageRow {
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

export interface PullState {
	lastPullAt: string | null;
	lastError: string | null;
	backlog: number;
}

export interface SettingsView {
	accountId: string;
	queueId: string;
	retentionDays: number;
	hasToken: boolean;
}

export interface EmailLogResponse {
	messages: MessageRow[];
	total: number;
	page: number;
	pageSize: number;
	domains: string[];
	state: PullState;
	settings: SettingsView;
}

export interface SettingsResponse {
	settings: SettingsView;
	state: PullState;
}
