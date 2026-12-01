import posthog from "posthog-js";

const projectToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";

if (projectToken) {
  posthog.init(projectToken, {
    api_host: host,
    asset_host: host,
    ui_host: "https://us.posthog.com",
    defaults: "2026-08-30",
    capture_pageview: "history_change",
    capture_pageleave: true,
    disable_session_recording: true,
    before_send: (event) => {
      if (!event?.properties) return event

      const properties = { ...event.properties }
      for (const [key, value] of Object.entries(properties)) {
        if (!/(url|pathname|referrer)/i.test(key) || typeof value !== 'string') continue

        try {
          const url = new URL(value, window.location.origin)
          url.pathname = url.pathname.replace(/^\/list\/[^/]+(?=\/|$)/, '/list/:token')
          url.search = ''
          url.hash = ''
          properties[key] = value.startsWith('/')
            ? `${url.pathname}${url.search}${url.hash}`
            : url.toString()
        } catch {
          // Keep non-URL values as-is.
        }
      }

      return { ...event, properties }
    },
  });
}
