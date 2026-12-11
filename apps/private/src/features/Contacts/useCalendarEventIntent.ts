import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { SdkAuthError, SdkError } from '@linagora/twake-sdk'
import Intents, { type CozyIntent, type StartedIntent } from 'cozy-interapp'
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

function readIdField(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim()
    return trimmed || null
  }
  if (typeof value !== 'object' || value === null) return null
  const record = value as Record<string, unknown>
  const candidate = record.uid
  return typeof candidate === 'string' && candidate.trim()
    ? candidate.trim()
    : null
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

function createWorkplaceIntents(
  sdk: Awaited<ReturnType<typeof ensureSdkSignedIn>>
): Intents {
  return new Intents({
    fetch: (method, path, body) =>
      sdk.stackClient.fetchJSON(
        method,
        // Sign the embedded Calendar page in when it loads.
        method === 'POST' && path === '/intents'
          ? '/intents?force_session_id=true'
          : path,
        body,
        { signal: AbortSignal.timeout(INTENT_TIMEOUT_MS) }
      )
  })
}

function getErrorStatus(error: unknown): number | undefined {
  return error instanceof SdkError || error instanceof SdkAuthError
    ? error.status
    : undefined
}

async function prepareCalendarIntent(
  platformURL: string | null | undefined,
  idToken: string | undefined,
  attendee: string
): Promise<
  { intent: CozyIntent; failure: null } | { intent: null; failure: OpenFailure }
> {
  if (!platformURL || !idToken) {
    return { intent: null, failure: 'workplaceUnavailable' }
  }

  let stage: IntentStage = 'workplace sign-in'
  try {
    const sdk = await ensureSdkSignedIn(platformURL, idToken)
    stage = 'intent creation'
    const intent = createWorkplaceIntents(sdk).create(
      'CREATE',
      'io.cozy.calendar.events',
      { attendees: [attendee] },
      ['GET']
    )
    const { attributes } = await intent
    const validationFailure = validateIntentAttributes(attributes)
    if (validationFailure) {
      return { intent: null, failure: validationFailure }
    }
    return { intent, failure: null }
  } catch (error) {
    console.error('[Calendar intent] Open failed', {
      stage,
      status: getErrorStatus(error)
    })
    return {
      intent: null,
      failure: stage === 'workplace sign-in' ? 'workplaceUnavailable' : 'failed'
    }
  }
}

async function finishStartedIntent(
  started: StartedIntent,
  isCancelled: () => boolean,
  onResult: (result: EventResult) => void,
  onClose: () => void
): Promise<void> {
  try {
    const created = await started
    if (isCancelled()) return
    if (created != null) {
      const eventId = extractEventId(created)
      if (!eventId) {
        console.warn(
          '[Calendar intent] Created event payload has no recognized id'
        )
      }
      onResult({ severity: 'success', eventId })
    }
    onClose()
  } catch (error) {
    if (isCancelled()) return
    console.error('[Calendar intent] Open failed', {
      stage: 'service handshake or response',
      status: getErrorStatus(error)
    })
    onResult({ severity: 'error' })
    onClose()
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
    let preferredWidth = CALENDAR_FORM_WIDTH
    let preferredHeight = CALENDAR_MIN_HEIGHT

    const resizeFrame = (): void => {
      // Calendar can measure its fields while they are constrained by the
      // frame. Keep a usable height even if it reports only the header/footer.
      const available = availableSize()
      const width = Math.floor(
        available.fullScreen
          ? available.width
          : Math.min(preferredWidth, available.width)
      )
      const height = Math.floor(Math.min(preferredHeight, available.height))
      container.querySelectorAll('iframe').forEach(frame => {
        frame.width = String(Math.max(1, width))
        frame.height = String(Math.max(1, height))
      })
    }

    const startIntent = (
      intent: CozyIntent,
      element: HTMLDivElement
    ): StartedIntent =>
      intent.start(element, {
        title,
        focus: false,
        className: 'u-bdw-0 u-maw-100',
        readyTimeout: INTENT_TIMEOUT_MS,
        onReady: () => {
          resizeFrame()
          setReady(true)
        },
        onServiceReady: resizeFrame,
        onResize: ({ dimensions }) => {
          preferredWidth = Math.max(
            CALENDAR_FORM_WIDTH,
            dimensions.width ?? CALENDAR_FORM_WIDTH
          )
          preferredHeight = Math.max(
            CALENDAR_MIN_HEIGHT,
            dimensions.height ?? CALENDAR_MIN_HEIGHT
          )
          resizeFrame()
        },
        onHideCross: () => setServiceOwnsClose(true),
        onShowCross: () => setServiceOwnsClose(false)
      })

    async function openIntent(element: HTMLDivElement): Promise<void> {
      const prepared = await prepareCalendarIntent(
        platformURL,
        idToken,
        attendee
      )
      if (cancelled) return
      if (prepared.failure) {
        setFailure(prepared.failure)
        return
      }

      started = startIntent(prepared.intent, element)
      await finishStartedIntent(started, () => cancelled, onResult, onClose)
    }

    void openIntent(container)
    window.addEventListener('resize', resizeFrame)
    window.visualViewport?.addEventListener('resize', resizeFrame)

    return () => {
      cancelled = true
      started?.stop()
      window.removeEventListener('resize', resizeFrame)
      window.visualViewport?.removeEventListener('resize', resizeFrame)
    }
  }, [attendee, container, idToken, onClose, onResult, platformURL, title])

  return { setContainer, ready, failure, serviceOwnsClose }
}
