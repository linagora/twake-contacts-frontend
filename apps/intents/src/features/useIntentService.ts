import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { makeIntents } from '@common/features/MailComposer/mailComposeIntent'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { SdkError, type Sdk } from '@linagora/twake-sdk'
import type { IntentServiceAPI } from 'cozy-interapp'
import { useEffect, useRef, useState } from 'react'

/**
 * Why the page cannot serve the intent, before the service exists (nothing
 * can be told to the client then: the page says it):
 * - `unavailable`: not in a frame, no platform for the user, or the stack
 *   refused the token
 * - `forbidden`: the stack does not let Contacts read the intent (its
 *   manifest or the token exchange are not set up)
 * - `untrustedFrame`: a page the intent does not allow frames the client
 * - `failed`: the stack or the client did not answer
 */
export type IntentServiceError =
  'unavailable' | 'forbidden' | 'untrustedFrame' | 'failed'

/** How long the client has to answer the `ready` message */
export const CLIENT_ANSWER_TIMEOUT_MS = 30_000

export type IntentServiceState =
  | { status: 'loading' }
  | {
      status: 'ready'
      service: IntentServiceAPI
      /** The data of the client when it answered, read once */
      data: unknown
    }
  | { status: 'failed'; error: IntentServiceError }

const failed = (error: IntentServiceError): IntentServiceState => ({
  status: 'failed',
  error
})

/** The client gets the error; called again, it is ignored */
export function failIntent(service: IntentServiceAPI, error: Error): void {
  try {
    service.throw(error)
  } catch {
    // Already answered
  }
}

async function withTimeout<T>(
  promise: Promise<T>,
  delayMs: number
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<null>(resolve => {
    timer = setTimeout(() => resolve(null), delayMs)
  })
  try {
    return await Promise.race([promise, timeout])
  } finally {
    clearTimeout(timer)
  }
}

// The client may still answer once the page gave up on it: it then gets an
// error, or it would wait for an answer that never comes
function failLateClient(pending: Promise<IntentServiceAPI>): void {
  void pending.then(
    late =>
      failIntent(
        late,
        new Error('Twake Contacts stopped waiting for the client')
      ),
    () => undefined
  )
}

// What cozy-interapp rejects with when the frame is not allowed
// (createService with requireFrameAncestors): its only sign of that refusal
const UNTRUSTED_FRAME_MESSAGE =
  'Intent service is framed by a page the intent does not allow'

function errorOf(error: unknown): IntentServiceError {
  if (error instanceof Error && error.message === UNTRUSTED_FRAME_MESSAGE) {
    return 'untrustedFrame'
  }
  return error instanceof SdkError && error.status === 403
    ? 'forbidden'
    : 'failed'
}

async function startService(
  intentId: string,
  sdk: Sdk
): Promise<IntentServiceState> {
  try {
    // The id given: cozy-interapp would read the first parameter only. Only
    // the origins the stack allows may frame the page
    const pending = makeIntents(sdk).createService(intentId, window, {
      requireFrameAncestors: true
    })
    const service = await withTimeout(pending, CLIENT_ANSWER_TIMEOUT_MS)
    if (service !== null) {
      return { status: 'ready', service, data: service.getData() }
    }
    failLateClient(pending)
    return failed('failed')
  } catch (error: unknown) {
    console.error('[intents] Cannot start the service', error)
    return failed(errorOf(error))
  }
}

interface StartInputs {
  platformURL: string
  idToken: string
}

// Null out of a frame (no client to answer), without a platform for the user
// or before the id token
function readStartInputs(
  isFramed: boolean,
  platformURL: string | null,
  idToken: string | undefined
): StartInputs | null {
  if (!isFramed || !platformURL || !idToken) return null
  return { platformURL, idToken }
}

async function signInAndStart(
  intentId: string,
  { platformURL, idToken }: StartInputs
): Promise<IntentServiceState> {
  let sdk: Sdk
  try {
    sdk = await ensureSdkSignedIn(platformURL, idToken)
  } catch (error: unknown) {
    console.error('[intents] The stack refused the token', error)
    return failed('unavailable')
  }
  return startService(intentId, sdk)
}

/**
 * The cozy-interapp service of the intent the page is for: signs the client
 * of the user's platform in with their id token, reads the intent, then waits
 * for the data of the client (the app that framed the page). Started once:
 * a second handshake would answer the client twice. Used by IntentPage.
 */
export function useIntentService(intentId: string): IntentServiceState {
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const [state, setState] = useState<IntentServiceState>({ status: 'loading' })
  const startedRef = useRef(false)
  const isFramed = window.parent !== window

  useEffect(() => {
    const inputs = readStartInputs(isFramed, platformURL, idToken)
    if (startedRef.current || inputs === null) return
    startedRef.current = true
    void signInAndStart(intentId, inputs).then(setState)
  }, [intentId, isFramed, platformURL, idToken])

  return readStartInputs(isFramed, platformURL, idToken)
    ? state
    : failed('unavailable')
}
