import posthog from 'posthog-js'

const isPostHogConfigured = Boolean(
  process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN &&
  process.env.NEXT_PUBLIC_POSTHOG_HOST
)

export function trackAnalyticsEvent(
  eventName: string,
  properties: Record<string, unknown> = {}
) {
  if (!isPostHogConfigured) return

  posthog.capture(eventName, properties)
}
