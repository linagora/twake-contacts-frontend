import { useAppSelector } from '@common/app/hooks'
import {
  getCalendarCreateUrl,
  getCalendarEventUrl,
  openCalendarEvent
} from '@common/utils/calendarSpaUrl'
import { CalendarEventSkeleton } from '@linagora/twake-app-skeleton/calendar'
import { Cross, Icon } from '@linagora/twake-icons'
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  IconButton,
  Snackbar,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import { createContext, useCallback, useContext, useRef, useState } from 'react'
import type { JSX, PropsWithChildren } from 'react'
import { useI18n } from 'twake-i18n'
import {
  type EventResult,
  type OpenFailure,
  useCalendarEventIntent
} from './useCalendarEventIntent'

const FAILURE_MESSAGE_KEYS: Record<OpenFailure, string> = {
  workplaceUnavailable: 'contacts.menu.createEventWorkplaceUnavailable',
  originMismatch: 'contacts.menu.createEventOriginMismatch',
  failed: 'contacts.menu.createEventFailed'
}

type EventResultToast = EventResult & { id: number }

type OpenCalendarEvent = (email: string) => void
const CalendarEventContext = createContext<OpenCalendarEvent | null>(null)

export const useCreateCalendarEvent = (): OpenCalendarEvent | null =>
  useContext(CalendarEventContext)

function CalendarEventResultSnackbar({
  resultToast,
  localpart,
  workplaceFqdn,
  onClose
}: {
  resultToast: EventResultToast
  localpart?: string
  workplaceFqdn?: string
  onClose: () => void
}): JSX.Element {
  const { t } = useI18n()
  const eventId =
    resultToast.severity === 'success' ? resultToast.eventId : null
  const canOpenEvent = Boolean(
    eventId && getCalendarEventUrl(eventId, { localpart, workplaceFqdn })
  )
  const messageKey =
    resultToast.severity === 'success'
      ? 'contacts.menu.createEventSuccess'
      : 'contacts.menu.createEventFailed'

  const handleOpen = (): void => {
    onClose()
    if (eventId) {
      openCalendarEvent(eventId, { localpart, workplaceFqdn })
    }
  }

  return (
    <Snackbar
      key={resultToast.id}
      open
      autoHideDuration={6000}
      onClose={(_event, reason) => {
        if (reason !== 'clickaway') onClose()
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert
        variant="filled"
        severity={resultToast.severity}
        action={
          <>
            {canOpenEvent && (
              <Button
                variant="text"
                color="inherit"
                size="small"
                onClick={handleOpen}
              >
                {t('contacts.menu.openEvent')}
              </Button>
            )}
            <IconButton
              color="inherit"
              size="small"
              aria-label={t('contacts.form.close')}
              onClick={onClose}
            >
              <Icon icon={Cross} />
            </IconButton>
          </>
        }
      >
        {t(messageKey)}
      </Alert>
    </Snackbar>
  )
}

export function CalendarEventIntentProvider({
  children
}: PropsWithChildren): JSX.Element {
  const userEmail = useAppSelector(state => state.user.userData?.email)
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const localpart = userEmail?.split('@')[0]
  const [attendee, setAttendee] = useState<string | null>(null)
  const [resultToast, setResultToast] = useState<EventResultToast | null>(null)
  const nextToastId = useRef(0)
  const open = useCallback((email: string) => {
    setAttendee(current => current ?? email)
  }, [])
  const close = useCallback(() => setAttendee(null), [])
  const showResult = useCallback((result: EventResult) => {
    nextToastId.current += 1
    setResultToast({ ...result, id: nextToastId.current })
  }, [])
  const closeToast = useCallback(() => setResultToast(null), [])

  return (
    <CalendarEventContext.Provider value={open}>
      {children}
      {attendee && (
        <CalendarEventDialog
          attendee={attendee}
          localpart={localpart}
          workplaceFqdn={workplaceFqdn}
          onClose={close}
          onResult={showResult}
        />
      )}
      {resultToast && (
        <CalendarEventResultSnackbar
          resultToast={resultToast}
          localpart={localpart}
          workplaceFqdn={workplaceFqdn}
          onClose={closeToast}
        />
      )}
    </CalendarEventContext.Provider>
  )
}

function getDialogPaperProps(
  title: string,
  showClose: boolean
): {
  'aria-label': string
  elevation?: number
  className?: string
} {
  const base = { 'aria-label': title }
  if (showClose) return base
  return {
    ...base,
    elevation: 0,
    className: 'u-w-auto u-bg-transparent u-ov-hidden'
  }
}

function CalendarEventDialogBody({
  failure,
  ready,
  isMobile,
  setContainer
}: {
  failure: OpenFailure | null
  ready: boolean
  isMobile: boolean
  setContainer: (node: HTMLDivElement | null) => void
}): JSX.Element {
  const { t } = useI18n()
  if (failure) {
    return (
      <DialogContent className="u-mb-2">
        <Alert severity="error">{t(FAILURE_MESSAGE_KEYS[failure])}</Alert>
      </DialogContent>
    )
  }

  return (
    <>
      {!ready && (
        <DialogContent className="u-p-0">
          <Typography role="status" className="u-visuallyhidden">
            {t('contacts.calendarEvent.loading')}
          </Typography>
          <CalendarEventSkeleton
            isMobile={isMobile}
            labels={{
              heading: t('contacts.calendarEvent.heading'),
              title: t('contacts.calendarEvent.title'),
              repeat: t('contacts.calendarEvent.repeat'),
              participants: t('contacts.calendarEvent.participants'),
              videoConference: t('contacts.calendarEvent.videoConference'),
              description: t('contacts.calendarEvent.description'),
              attachment: t('contacts.calendarEvent.attachment'),
              location: t('contacts.calendarEvent.location'),
              calendar: t('contacts.calendarEvent.calendar'),
              moreOptions: t('contacts.calendarEvent.moreOptions'),
              save: t('contacts.form.save')
            }}
          />
        </DialogContent>
      )}
      <Box
        ref={setContainer}
        className={ready ? 'u-flex' : 'u-pos-absolute u-o-0'}
        inert={!ready}
      />
    </>
  )
}

function CalendarEventDialog({
  attendee,
  localpart,
  workplaceFqdn,
  onClose,
  onResult
}: {
  attendee: string
  localpart?: string
  workplaceFqdn?: string
  onClose: () => void
  onResult: (result: EventResult) => void
}): JSX.Element {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const title = t('contacts.calendarEvent.heading')
  const { setContainer, ready, failure, serviceOwnsClose } =
    useCalendarEventIntent({
      attendee,
      title,
      isMobile,
      onClose,
      onResult
    })
  const showClose = !ready || Boolean(failure) || !serviceOwnsClose
  const fallbackUrl = failure
    ? getCalendarCreateUrl(attendee, { localpart, workplaceFqdn })
    : null

  return (
    <Dialog
      open
      onClose={showClose ? onClose : undefined}
      slotProps={{ paper: getDialogPaperProps(title, showClose) }}
      size={showClose ? 'medium' : 'full'}
      maxWidth={false}
      fullWidth={showClose}
      fullScreen={isMobile}
    >
      {failure && (
        <DialogTitle className="dialogTitleWithClose">{title}</DialogTitle>
      )}
      {showClose && (
        <DialogCloseButton
          aria-label={t('contacts.form.close')}
          onClick={onClose}
        />
      )}
      <CalendarEventDialogBody
        failure={failure}
        ready={ready}
        isMobile={isMobile}
        setContainer={setContainer}
      />
      {fallbackUrl && (
        <DialogActions>
          <Button
            component="a"
            href={fallbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            variant="contained"
          >
            {t('contacts.calendarEvent.openInNewTab')}
          </Button>
        </DialogActions>
      )}
    </Dialog>
  )
}
