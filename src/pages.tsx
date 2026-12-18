"use client";

import layout from "./pages/layout";
import listPage from "./pages/email-log/page";
import settingsPage from "./pages/email-log/settings/page";

/** Screens and layouts by the name the thin files in src/app ask for. */
export default {
	"email-log": listPage,
	"email-log/settings": settingsPage,
	layout,
};
