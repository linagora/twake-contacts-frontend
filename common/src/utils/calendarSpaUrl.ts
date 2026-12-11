import { config } from '@common/config'
import {
  resolveCalendarSpaUrl,
  type UriTemplateContext
} from '@linagora/twake-utils'

/**
 * Build the deep link URL for an existing calendar event.
 * Uses CALENDAR_SPA_URL configuration.
 *
 * @param eventId - The calendar event identifier
 * @param context - Optional context for URL resolution (localpart, workplaceFqdn)
 * @returns the event URL, or null if CALENDAR_SPA_URL is not configured or eventId is empty
 */
export function getCalendarEventUrl(
  eventId: string,
  context: Omit<UriTemplateContext, 'target'> = {}
): string | null {
  const trimmedId = eventId.trim()
  const template = config.CALENDAR_SPA_URL
  if (!trimmedId || !template) return null

  const baseUrl = resolveCalendarSpaUrl(template, {
    ...context,
    workplaceFqdnFallback: config.WORKPLACE_FQDN_FALLBACK
  })
  if (!baseUrl) return null

  return `${baseUrl.replace(/\/+$/, '')}/events/${encodeURIComponent(trimmedId)}`
}

/**
 * Open an existing calendar event in a new tab.
 * Uses CALENDAR_SPA_URL configuration.
 *
 * @param eventId - The calendar event identifier
 * @param context - Optional context for URL resolution (localpart, workplaceFqdn)
 * @returns true if the calendar event was opened, false otherwise
 */
export function openCalendarEvent(
  eventId: string,
  context: Omit<UriTemplateContext, 'target'> = {}
): boolean {
  const url = getCalendarEventUrl(eventId, context)
  if (!url) return false

  window.open(url, '_blank', 'noopener,noreferrer')
  return true
}
