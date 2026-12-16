import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import {
  createSdk,
  SdkAuthError,
  SdkError,
  type Sdk
} from '@linagora/twake-sdk'
import { Intents, type CozyIntent, type StartedIntent } from 'cozy-interapp'
import { useEffect, useEffectEvent, useState } from 'react'

const INTENT_TIMEOUT_MS = 30_000
const CALENDAR_FORM_WIDTH = 570
const CALENDAR_MIN_HEIGHT = 640
const DESKTOP_DIALOG_MARGIN = 64

export type OpenFailure = 'workplaceUnavailable' | 'originMismatch' | 'failed'
export type EventResult =
  { severity: 'success'; eventId: string | null } | { severity: 'error' }

type IntentStage =
  'workplace sign-in' | 'intent creation' | 'service handshake or response'

type PreparedCalendarIntent =
  { intent: CozyIntent; failure: null } | { intent: null; failure: OpenFailure }

function readIdField(value: unknown): string | null {
  const candidate =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>).uid
      : value
  return typeof candidate === 'string' ? candidate.trim() || null : null
}

function extractEventId(document: unknown): string | null {
  const direct = readIdField(document)
  if (direct) return direct
  if (typeof document !== 'object' || document === null) return null
  const record = document as Record<string, unknown>
  return readIdField(record.data) ?? readIdField(record.event)
}

function validateIntentAttributes(attributes: {
  services?: unknown[]
  client?: string
}): OpenFailure | null {
  if (!attributes.services?.length) {
    console.error(
      '[Calendar intent] The workplace returned no Calendar service'
    )
    return 'failed'
  }

  // Calendar sends the handshake to the exact client origin named by the stack.
  const contactsOrigin = window.location.origin
  if (attributes.client !== contactsOrigin) {
    const registeredOrigin = attributes.client
      ? URL.parse(attributes.client)?.origin
      : undefined
    console.error(
      '[Calendar intent] The workplace did not register this Contacts origin as the intent client',
      { contactsOrigin, registeredOrigin }
    )
    return 'originMismatch'
  }

  return null
}

function createWorkplaceIntents(sdk: Sdk, signal: AbortSignal): Intents {
  return new Intents({
    fetch: (method, path, body) =>
      sdk.stackClient.fetchJSON(
        method,
        // Sign the embedded Calendar page in when it loads.
        method === 'POST' && path === '/intents'
          ? '/intents?force_session_id=true'
          : path,
        body,
        { signal }
      )
  })
}

function getErrorStatus(error: unknown): number | undefined {
  return error instanceof SdkError || error instanceof SdkAuthError
    ? error.status
    : undefined
}

async function requestCalendarIntent(
  sdk: Sdk,
  attendee: string,
  signal: AbortSignal
): Promise<PreparedCalendarIntent> {
  const intent = createWorkplaceIntents(sdk, signal).create(
    'CREATE',
    'io.cozy.calendar.events',
    { attendees: [attendee] },
    ['GET']
  )
  const { attributes } = await intent
  signal.throwIfAborted()
  const failure = validateIntentAttributes(attributes)
  // Keep the thenable wrapped so callers can still call start().
  return failure ? { intent: null, failure } : { intent, failure: null }
}

async function waitForCalendarRequest(
  request: () => Promise<PreparedCalendarIntent>,
  signal: AbortSignal
): Promise<PreparedCalendarIntent> {
  signal.throwIfAborted()
  const aborted = Promise.withResolvers<never>()
  const rejectOnAbort = (): void => aborted.reject(signal.reason)
  signal.addEventListener('abort', rejectOnAbort, { once: true })
  try {
    return await Promise.race([request(), aborted.promise])
  } finally {
    signal.removeEventListener('abort', rejectOnAbort)
  }
}

async function signInToWorkplace(
  sdk: Sdk,
  idToken: string,
  signal: AbortSignal
): Promise<void> {
  await sdk.login(idToken)
  // The SDK can finish signing in after the caller has stopped waiting.
  if (signal.aborted) sdk.logout()
  signal.throwIfAborted()
}

async function prepareCalendarIntent(
  platformURL: string | null | undefined,
  idToken: string | undefined,
  attendee: string,
  signal: AbortSignal
): Promise<PreparedCalendarIntent> {
  if (!platformURL || !idToken) {
    return { intent: null, failure: 'workplaceUnavailable' }
  }

  // SDK 1.3.4 cannot abort token exchange or a shared 401 refresh. Isolate
  // each Calendar attempt so reopening can always start a new exchange.
  const sdk = createSdk({ platformURL })
  let stage: IntentStage = 'workplace sign-in'
  try {
    return await waitForCalendarRequest(async () => {
      await signInToWorkplace(sdk, idToken, signal)
      signal.throwIfAborted()
      stage = 'intent creation'
      return requestCalendarIntent(sdk, attendee, signal)
    }, signal)
  } catch (error) {
    if (error instanceof Error && error.name !== 'AbortError') {
      console.error('[Calendar intent] Open failed', {
        stage,
        status: getErrorStatus(error)
      })
    }
    return {
      intent: null,
      failure: stage === 'workplace sign-in' ? 'workplaceUnavailable' : 'failed'
    }
  } finally {
    if (signal.aborted) sdk.logout()
  }
}

function notifyCreatedEvent(
  created: unknown,
  onResult: (result: EventResult) => void
): void {
  if (created == null) return
  const eventId = extractEventId(created)
  if (!eventId) {
    console.warn('[Calendar intent] Created event payload has no recognized id')
  }
  onResult({ severity: 'success', eventId })
}

async function finishStartedIntent(
  started: StartedIntent,
  isCancelled: () => boolean,
  {
    onResult,
    onClose,
    onError
  }: {
    onResult: (result: EventResult) => void
    onClose: () => void
    onError: () => void
  }
): Promise<void> {
  try {
    const created = await started
    if (isCancelled()) return
    notifyCreatedEvent(created, onResult)
    onClose()
  } catch (error) {
    if (isCancelled()) return
    console.error('[Calendar intent] Open failed', {
      stage: 'service handshake or response',
      status: getErrorStatus(error)
    })
    onError()
  }
}

function observeCalendarFrame(
  container: HTMLDivElement,
  getAvailableSize: () => { width: number; height: number; fullScreen: boolean }
): {
  resize: () => void
  resizeTo: (dimensions: { width?: number; height?: number }) => void
  disconnect: () => void
} {
  let preferredWidth = CALENDAR_FORM_WIDTH
  let preferredHeight = CALENDAR_MIN_HEIGHT
  const viewport = window.visualViewport

  const resize = (): void => {
    const available = getAvailableSize()
    const width = available.fullScreen
      ? available.width
      : Math.min(preferredWidth, available.width)
    const height = Math.min(preferredHeight, available.height)
    container.querySelectorAll('iframe').forEach(frame => {
      frame.width = String(Math.max(1, Math.floor(width)))
      frame.height = String(Math.max(1, Math.floor(height)))
    })
  }

  window.addEventListener('resize', resize)
  viewport?.addEventListener('resize', resize)
  return {
    resize,
    resizeTo: ({ width, height }) => {
      // The frame can constrain Calendar's measurement to its header/footer.
      preferredWidth = Math.max(
        CALENDAR_FORM_WIDTH,
        width ?? CALENDAR_FORM_WIDTH
      )
      preferredHeight = Math.max(
        CALENDAR_MIN_HEIGHT,
        height ?? CALENDAR_MIN_HEIGHT
      )
      resize()
    },
    disconnect: () => {
      window.removeEventListener('resize', resize)
      viewport?.removeEventListener('resize', resize)
    }
  }
}

export function useCalendarEventIntent({
  attendee,
  title,
  isMobile,
  onClose,
  onResult
}: {
  attendee: string
  title: string
  isMobile: boolean
  onClose: () => void
  onResult: (result: EventResult) => void
}): {
  setContainer: (node: HTMLDivElement | null) => void
  ready: boolean
  failure: OpenFailure | null
  serviceOwnsClose: boolean
} {
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [ready, setReady] = useState(false)
  const [failure, setFailure] = useState<OpenFailure | null>(null)
  const [serviceOwnsClose, setServiceOwnsClose] = useState(false)

  const availableSize = useEffectEvent(() => {
    const viewport = window.visualViewport
    const margin = isMobile ? 0 : DESKTOP_DIALOG_MARGIN
    return {
      width: (viewport?.width ?? window.innerWidth) - margin,
      height: (viewport?.height ?? window.innerHeight) - margin,
      fullScreen: isMobile
    }
  })

  useEffect(() => {
    if (!container) return

    let cancelled = false
    let started: StartedIntent | undefined
    let frameTimer: ReturnType<typeof setTimeout> | undefined
    let formReady = false
    const controller = new AbortController()
    const requestTimer = setTimeout(() => {
      controller.abort(
        new DOMException('Calendar startup timed out', 'TimeoutError')
      )
    }, INTENT_TIMEOUT_MS)
    const frame = observeCalendarFrame(container, () => availableSize())

    const startIntent = (
      intent: CozyIntent,
      element: HTMLDivElement
    ): StartedIntent =>
      intent.start(element, {
        title,
        focus: false,
        className: 'u-bdw-0 u-maw-100',
        onReady: frame.resize,
        onReadyToUse: () => {
          clearTimeout(frameTimer)
          formReady = true
          frame.resize()
          setReady(true)
        },
        onServiceReady: frame.resize,
        onResize: ({ dimensions }) => frame.resizeTo(dimensions),
        onHideCross: () => setServiceOwnsClose(true),
        onShowCross: () => setServiceOwnsClose(false)
      })

    async function openIntent(element: HTMLDivElement): Promise<void> {
      const prepared = await prepareCalendarIntent(
        platformURL,
        idToken,
        attendee,
        controller.signal
      )
      clearTimeout(requestTimer)
      if (cancelled) return
      if (prepared.failure) {
        setFailure(prepared.failure)
        return
      }

      started = startIntent(prepared.intent, element)
      frameTimer = setTimeout(() => {
        started?.stop()
        setFailure('failed')
      }, INTENT_TIMEOUT_MS)
      await finishStartedIntent(started, () => cancelled, {
        onResult,
        onClose,
        onError: () => {
          if (!formReady) {
            setFailure('failed')
            return
          }
          onResult({ severity: 'error' })
          onClose()
        }
      })
      clearTimeout(frameTimer)
    }

    void openIntent(container)

    return () => {
      cancelled = true
      clearTimeout(requestTimer)
      clearTimeout(frameTimer)
      controller.abort()
      started?.stop()
      frame.disconnect()
    }
  }, [attendee, container, idToken, onClose, onResult, platformURL, title])

  return { setContainer, ready, failure, serviceOwnsClose }
}
