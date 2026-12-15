import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { Intents } from 'cozy-interapp'

// The contract of Twake Mail: twake-mail-frontend docs/cozy-intents.md
export const MAIL_COMPOSE_ACTION = 'CREATE'
export const MAIL_COMPOSE_TYPE = 'io.cozy.mails'

/** How the composer closed: sent, kept in the drafts, or left. */
export type MailComposeOutcome = 'sent' | 'draft' | 'cancelled'

/**
 * What Twake Mail answers: `{ status: 'sent' }`, `{ status: 'draft', draftId }`,
 * null when the user leaves.
 */
export function computeMailComposeOutcome(result: unknown): MailComposeOutcome {
  if (typeof result !== 'object' || result === null) return 'cancelled'
  const status = 'status' in result ? result.status : null
  return status === 'sent' || status === 'draft' ? status : 'cancelled'
}

/**
 * The intents of cozy-interapp, created on the stack with the SDK's token.
 * The SDK signs in on the first request: the dialog opens at once on a click.
 */
export function makeIntents(platformURL: string, idToken: string): Intents {
  return new Intents({
    fetch: async (method, path, body) => {
      const sdk = await ensureSdkSignedIn(platformURL, idToken)
      return sdk.fetchJSON(`/${path.replace(/^\/+/, '')}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      })
    }
  })
}
