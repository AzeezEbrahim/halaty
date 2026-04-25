/**
 * Detect if the current page is loaded inside an in-app webview rather
 * than a standalone browser. Google's "Use secure browsers" policy
 * (error 403: disallowed_useragent) blocks OAuth in most webviews to
 * prevent credential theft, so we surface a helpful message and offer
 * to open the page in the system browser.
 *
 * Returns null on the server (no `navigator`).
 */

const WEBVIEW_PATTERNS: { name: string; pattern: RegExp }[] = [
  // Meta family
  { name: "Facebook", pattern: /\bFB[AI]V?\/[\d.]+/i },
  { name: "Instagram", pattern: /Instagram/i },
  { name: "Messenger", pattern: /\bMessenger/i },
  // X / Twitter
  { name: "X", pattern: /Twitter/i },
  // TikTok
  { name: "TikTok", pattern: /\bmusical_ly\b|\bByteLocale\b|\bByteFullScreen\b|\bTikTok/i },
  // LinkedIn
  { name: "LinkedIn", pattern: /\bLinkedIn(?:App)?/i },
  // Snapchat
  { name: "Snapchat", pattern: /Snapchat/i },
  // Telegram / WhatsApp / Line
  { name: "Telegram", pattern: /\bTelegramBot\b|\bTGWebView\b/i },
  { name: "WhatsApp", pattern: /\bWhatsApp/i },
  { name: "Line", pattern: /\bLine\//i },
  // Slack / Discord
  { name: "Slack", pattern: /\bSlack\b/i },
  { name: "Discord", pattern: /\bDiscord\b/i },
  // Generic Android WebView (without "wv" → it's Chrome-on-Android, OK)
  { name: "WebView", pattern: /; wv\)/ },
];

export interface WebViewDetection {
  isWebView: boolean;
  /** Human-readable name of the host app, if recognized. */
  appName?: string;
  /** Best guess of the underlying mobile OS for instructions. */
  os: "ios" | "android" | "other";
}

export function detectWebView(): WebViewDetection {
  if (typeof navigator === "undefined") {
    return { isWebView: false, os: "other" };
  }
  const ua = navigator.userAgent || "";
  const os: WebViewDetection["os"] = /iphone|ipad|ipod/i.test(ua)
    ? "ios"
    : /android/i.test(ua)
      ? "android"
      : "other";

  for (const { name, pattern } of WEBVIEW_PATTERNS) {
    if (pattern.test(ua)) {
      return { isWebView: true, appName: name, os };
    }
  }
  return { isWebView: false, os };
}

/**
 * Best-effort instructions for opening the current page in the system
 * browser given the host app + OS. Used in the warning UI.
 */
export function openInBrowserHint(d: WebViewDetection): string {
  if (!d.isWebView) return "";
  const what = d.appName ?? "this app";
  if (d.os === "ios") {
    return `Tap the share icon (□↑) at the bottom and choose "Open in Safari" or "Open in Chrome" to sign in with Google.`;
  }
  if (d.os === "android") {
    return `Tap the menu (⋮) at the top right of ${what} and choose "Open in Chrome" or "Open in browser" to sign in with Google.`;
  }
  return `Open this page in your default browser to sign in with Google.`;
}
