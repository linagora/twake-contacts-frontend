import { config } from '@common/config'
import {
  generateMailComposerUrl,
  type UriTemplateContext
} from '@linagora/twake-utils'

/**
 * The page of the mail composer for the given recipient(s), from the
 * MAIL_SPA_URL configuration; null when it is not configured.
 */
export function getMailComposerUrl(
  recipients: string | string[],
  context: Omit<UriTemplateContext, 'target'> = {}
): string | null {
  const template = config.MAIL_SPA_URL
  if (!template) return null

  const recipientList = Array.isArray(recipients) ? recipients : [recipients]
  return (
    generateMailComposerUrl(template, recipientList, {
      ...context,
      workplaceFqdnFallback: config.WORKPLACE_FQDN_FALLBACK
    }) || null
  )
}

/**
 * Open the mail composer in a new tab for the given recipient(s).
 * Uses MAIL_SPA_URL configuration.
 *
 * @param recipients - The recipient email address(es)
 * @param context - Optional context for URL resolution (localpart, workplaceFqdn)
 * @returns true if the composer was opened, false if MAIL_SPA_URL is not configured
 */
export function openMailComposer(
  recipients: string | string[],
  context: Omit<UriTemplateContext, 'target'> = {}
): boolean {
  const url = getMailComposerUrl(recipients, context)
  if (!url) return false

  window.open(url, '_blank', 'noopener,noreferrer')
  return true
}
