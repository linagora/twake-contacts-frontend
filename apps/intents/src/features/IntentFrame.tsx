import { Box, Stack, Typography } from '@linagora/twake-mui'
import type { IntentServiceAPI } from 'cozy-interapp'
import type { JSX, ReactNode } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useI18n } from 'twake-i18n'
import { failIntent, type IntentServiceError } from './useIntentService'

/** What the page says when it cannot serve the intent */
export type IntentMessage =
  IntentServiceError | 'sessionExpired' | 'unsupported' | 'invalidData'

/**
 * Why the intent cannot be served, as the whole page of the frame: the app
 * that framed it keeps its own close button
 */
export function IntentMessageScreen({
  message
}: {
  message: IntentMessage
}): JSX.Element {
  const { t } = useI18n()
  return (
    <Stack
      component="main"
      spacing={1}
      className="u-flex-items-center u-flex-justify-center u-ta-center u-p-1-half u-h-100"
    >
      <Typography variant="h5" component="h1">
        {t(`intents.${message}.title`)}
      </Typography>
      <Typography>{t(`intents.${message}.description`)}</Typography>
    </Stack>
  )
}

export interface RejectedIntentProps {
  service: IntentServiceAPI
  message: IntentMessage
  /** What the client gets */
  error: string
}

/** Tells the client the intent fails, once, and the user why */
export function RejectedIntent({
  service,
  message,
  error
}: RejectedIntentProps): JSX.Element {
  const answeredRef = useRef(false)

  useEffect(() => {
    if (answeredRef.current) return
    answeredRef.current = true
    failIntent(service, new Error(error))
  }, [service, error])

  return <IntentMessageScreen message={message} />
}

/**
 * Answers the client once: the result, null (cancelled) or an error (the
 * intent fails). cozy-interapp throws on a second answer; the ref drops it.
 */
export function useSettle<Result>(
  service: IntentServiceAPI
): (result: Result | null | Error) => void {
  const settledRef = useRef(false)
  return useCallback(
    result => {
      if (settledRef.current) return
      settledRef.current = true
      if (result === null) service.cancel()
      else if (result instanceof Error) failIntent(service, result)
      else service.terminate(result)
    },
    [service]
  )
}

/**
 * Once something is shown, tells the client the service is ready to use and
 * hides its close button: the form has its own. Once, under
 * StrictMode too (cozy-interapp throws on a second call).
 */
export function useNotifyShown(
  service: IntentServiceAPI,
  isShown: boolean
): void {
  const notifiedRef = useRef(false)
  useEffect(() => {
    if (!isShown || notifiedRef.current) return
    notifiedRef.current = true
    service.notifyReadyToUse()
    service.hideCross()
  }, [service, isShown])
}

/** The width the page asks the dialog of the client for */
const INTENT_WIDTH = 720

const isScrolled = (element: Element): boolean =>
  ['auto', 'scroll'].includes(getComputedStyle(element).overflowY)

const isPositioned = (element: Element): boolean =>
  getComputedStyle(element).position === 'absolute'

/**
 * How much taller the scrolled part (the content of the dialog) would be with
 * nothing cut: its children and its padding less its box, which the frame
 * makes smaller or, flexed, taller than them (then less than 0)
 */
function cutHeight(part: HTMLElement): number {
  if (!isScrolled(part)) return 0
  const style = getComputedStyle(part)
  const children = Array.from(part.children) as HTMLElement[]
  const content =
    parseFloat(style.paddingTop) +
    parseFloat(style.paddingBottom) +
    children.reduce((sum, child) => sum + child.offsetHeight, 0)
  return content - part.clientHeight
}

/** The height of the parts laid out in the box, with nothing cut */
function formHeight(main: HTMLElement, parts: HTMLElement[]): number {
  const last = parts.at(-1)
  if (!last) return 0
  const laidOut =
    last.getBoundingClientRect().bottom -
    main.getBoundingClientRect().top +
    parseFloat(getComputedStyle(last).marginBottom)
  return laidOut + parts.reduce((sum, part) => sum + cutHeight(part), 0)
}

/**
 * What the page of an intent shows, as the page itself: the `main` landmark,
 * never a dialog of its own (the client draws the dialog around the frame).
 * The content lays itself out with the dialog parts of twake-mui: this box
 * fills the frame, positions their close button, and only their content
 * scrolls when the client makes the frame smaller than the form (its title
 * and actions stay).
 * A ResizeObserver asks the client for the size of the form each time it
 * changes, 720 px wide, as high as its parts with nothing cut.
 */
export function IntentFrame({
  service,
  children
}: {
  service: IntentServiceAPI
  children: ReactNode
}): JSX.Element {
  const lastHeight = useRef<number | null>(null)
  // A callback ref, whose cleanup stops observing (React 19)
  const observe = useCallback(
    (main: HTMLElement | null) => {
      if (!main) return
      const parts = (): HTMLElement[] =>
        (Array.from(main.children) as HTMLElement[]).filter(
          part => !isPositioned(part)
        )
      const observer = new ResizeObserver(() => {
        const height = Math.ceil(formHeight(main, parts()))
        if (height === lastHeight.current) return
        lastHeight.current = height
        try {
          service.resizeClient({ width: INTENT_WIDTH, height })
        } catch {
          observer.disconnect()
        }
      })
      // The parts and what they hold: the content grows inside its box
      parts().forEach(part => {
        observer.observe(part)
        Array.from(part.children).forEach(child => observer.observe(child))
      })
      return (): void => observer.disconnect()
    },
    [service]
  )
  return (
    <Box
      component="main"
      ref={observe}
      className="u-pos-relative u-flex u-flex-column u-h-100"
    >
      {children}
    </Box>
  )
}
