import { config } from '@common/config'
import { ChatDockInset } from '@common/features/ChatIntent/ChatIntentProvider'
import { openMailComposer } from '@common/utils/mailSpaUrl'
import { MailComposerSkeleton } from '@linagora/twake-app-skeleton/mail'
import type { Sdk } from '@linagora/twake-sdk'
import {
  Box,
  Button,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogDragHandle,
  DialogTitle,
  DockedDialog,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import { useContext, useEffect, useId, useRef, useState } from 'react'
import { useI18n } from 'twake-i18n'
import {
  computeMailComposeOutcome,
  MAIL_COMPOSE_READY_TIMEOUT_MS,
  startMailCompose,
  type MailComposeOutcome
} from './mailComposeIntent'

interface MailComposerDialogProps {
  sdk: Sdk
  to: string
  workplaceFqdn?: string
  onClose: (outcome: MailComposeOutcome) => void
}

/**
 * loading: the dialog shows a skeleton of the composer, Twake Mail loading in
 * it hidden; ready: the composer of Twake Mail shows
 */
type ComposerStatus = 'loading' | 'ready' | 'failed'

const frameClassNames: Record<ComposerStatus, string> = {
  loading: 'u-pos-absolute u-top-0 u-left-0 u-w-100 u-h-100',
  ready: 'u-flex-auto',
  failed: 'u-hide'
}

export const MailComposerDialog: React.FC<MailComposerDialogProps> = ({
  sdk,
  to,
  workplaceFqdn,
  onClose
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const titleId = useId()
  // The dialog mounts its content after its first render: wait for the node
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<ComposerStatus>('loading')
  // Twake Mail draws its own close button, which saves the draft
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!container) return
    let isActive = true
    const started = startMailCompose(sdk, container, {
      to: [to],
      frameTitle: t('contacts.mailComposer.frameTitle'),
      events: {
        onReadyToUse: () => {
          clearTimeout(timer)
          if (isActive) setStatus('ready')
        },
        onHideCross: () => {},
        onShowCross: () => {}
      }
    })
    const fail = (): void => {
      clearTimeout(timer)
      if (!isActive) return
      isActive = false
      started.stop()
      setStatus('failed')
    }
    const timer = setTimeout(fail, MAIL_COMPOSE_READY_TIMEOUT_MS)
    const wait = async (): Promise<void> => {
      try {
        const result = await started
        clearTimeout(timer)
        if (isActive) onCloseRef.current(computeMailComposeOutcome(result))
      } catch {
        fail()
      }
    }
    void wait()
    return (): void => {
      isActive = false
      clearTimeout(timer)
      started.stop()
    }
    // The title of the frame is read once, when it is made
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container, sdk, to])

  const handleCancel = (): void => onClose('cancelled')

  const handleOpenInNewTab = (): void => {
    openMailComposer(to, { workplaceFqdn })
    onClose('cancelled')
  }

  const isFailed = status === 'failed'
  const isFullScreen = isMobile && !isFailed
  // Beside the open chats, at their left
  const chatDockInset = useContext(ChatDockInset)
  const isLoading = status === 'loading'

  // Beside the contacts, which stay usable: only its own close buttons close
  // it, Mail's saving the draft
  return (
    <DockedDialog
      open
      draggable
      aria-labelledby={titleId}
      // On desktop the composer is wider (800px) than tall (32rem), the height
      // capped to the window; on mobile it fills the screen
      size={isFailed ? 'medium' : 'large'}
      fullScreen={isFullScreen}
      sx={
        chatDockInset > 0 && !isFullScreen
          ? { marginRight: `${chatDockInset}px` }
          : undefined
      }
      className={isFailed || isMobile ? undefined : 'u-h-6'}
    >
      <DialogTitle
        id={titleId}
        className={isFailed ? 'dialogTitleWithClose' : 'u-visuallyhidden'}
      >
        {t('contacts.mailComposer.title')}
      </DialogTitle>
      {/* Mail lays itself out for the width of the frame when it starts:
          hidden with display none, it would be 0px wide and draw its phone
          layout, without its header. While it loads, the frame keeps the size
          of the dialog under the skeleton, out of reach of the keyboard */}
      <Box
        ref={setContainer}
        data-testid="mail-composer-frame"
        aria-busy={isLoading}
        inert={isLoading}
        className={`u-flex u-ov-hidden ${frameClassNames[status]}`}
      />
      {isLoading && (
        <Box className="u-pos-relative u-flex-auto u-ov-hidden">
          {/* The skeleton is hidden from assistive technologies: say it here */}
          <Typography role="status" className="u-visuallyhidden">
            {t('contacts.mailComposer.loading')}
          </Typography>
          <MailComposerSkeleton
            data-testid="mail-composer-skeleton"
            to={to}
            isMobile={isMobile}
            // Closes as the close button of Mail, before Mail is there
            onClose={handleCancel}
            labels={{
              title: t('contacts.mailComposer.newMessage'),
              subject: t('contacts.mailComposer.subject'),
              send: t('contacts.mailComposer.send'),
              loading: t('contacts.mailComposer.loading'),
              close: t('contacts.form.close')
            }}
          />
        </Box>
      )}
      {isFailed && (
        <>
          <DialogContent>
            <DialogContentText>
              {t('contacts.mailComposer.unavailable')}
            </DialogContentText>
          </DialogContent>
          <DialogActions>
            <Button variant="outlined" onClick={handleCancel}>
              {t('contacts.form.close')}
            </Button>
            {config.MAIL_SPA_URL && (
              <Button variant="contained" onClick={handleOpenInNewTab}>
                {t('contacts.mailComposer.openInNewTab')}
              </Button>
            )}
          </DialogActions>
        </>
      )}
      {/* The page gets no pointer events from the frame: an invisible handle
          over the title of Mail's header moves the dialog, leaving Mail's
          close button (the last 48px) free. Its height is a padding: twake-css
          has no 3rem height */}
      {!isMobile && !isFailed && (
        <DialogDragHandle
          data-testid="mail-composer-drag-handle"
          className="u-pos-absolute u-top-0 u-left-0 u-right-xxl u-pt-3"
        />
      )}
    </DockedDialog>
  )
}
