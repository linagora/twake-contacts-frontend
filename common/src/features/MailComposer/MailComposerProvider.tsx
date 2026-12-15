import { useAppSelector } from '@common/app/hooks'
import { selectPlatformURL } from '@common/app/selectors/selectPlatformURL'
import { getMailComposerUrl, openMailComposer } from '@common/utils/mailSpaUrl'
import { MailComposerSkeleton } from '@linagora/twake-app-skeleton/mail'
import {
  Alert,
  IntentDialog,
  Snackbar,
  useBreakpoints,
  type IntentCreate
} from '@linagora/twake-mui'
import { useCallback, useMemo, useState } from 'react'
import { useI18n } from 'twake-i18n'
import {
  computeMailComposeOutcome,
  MAIL_COMPOSE_ACTION,
  MAIL_COMPOSE_TYPE,
  makeIntents,
  type MailComposeOutcome
} from './mailComposeIntent'
import { MailComposerContext, type MailComposer } from './useMailComposer'

type ClosedOutcome = Exclude<MailComposeOutcome, 'cancelled'>

interface ComposeRequest {
  to: string
  create: IntentCreate
}

/**
 * Opens a new email in the composer of Twake Mail, a cozy-stack intent
 * (CREATE io.cozy.mails) shown in a dialog; in a new tab (MAIL_SPA_URL) when
 * the user cannot sign in to the platform.
 */
export const MailComposerProvider: React.FC<{ children: React.ReactNode }> = ({
  children
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const platformURL = useAppSelector(selectPlatformURL)
  const idToken = useAppSelector(state => state.user.tokens?.id_token)
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const [request, setRequest] = useState<ComposeRequest | null>(null)
  const [outcome, setOutcome] = useState<ClosedOutcome>('sent')
  const [isOutcomeShown, setOutcomeShown] = useState(false)

  const composeMail = useCallback(
    (to: string): void => {
      if (!platformURL || !idToken) {
        openMailComposer(to, { workplaceFqdn })
        return
      }
      // Taken at the click: a renewed ID token must not restart the composer
      const intents = makeIntents(platformURL, idToken)
      setRequest({
        to,
        create: (action, type, data) => intents.create(action, type, data)
      })
    },
    [platformURL, idToken, workplaceFqdn]
  )

  const handleComplete = useCallback((document: unknown): void => {
    setRequest(null)
    const closed = computeMailComposeOutcome(document)
    if (closed === 'cancelled') return
    setOutcome(closed)
    setOutcomeShown(true)
  }, [])

  const handleClose = useCallback((): void => setRequest(null), [])

  const value = useMemo<MailComposer>(() => ({ composeMail }), [composeMail])

  return (
    <MailComposerContext.Provider value={value}>
      {children}
      {request && (
        <IntentDialog
          open
          action={MAIL_COMPOSE_ACTION}
          type={MAIL_COMPOSE_TYPE}
          data={{ to: [request.to] }}
          title={t('contacts.mailComposer.title')}
          create={request.create}
          // Twake Mail draws its own close button, which saves the draft
          showCloseButton={false}
          loadingView={
            <MailComposerSkeleton
              data-testid="mail-composer-skeleton"
              to={request.to}
              isMobile={isMobile}
              labels={{
                title: t('contacts.mailComposer.newMessage'),
                subject: t('contacts.mailComposer.subject'),
                send: t('contacts.mailComposer.send'),
                loading: t('contacts.mailComposer.loading')
              }}
            />
          }
          // Offered when cozy-interapp rejects the intent because the stack
          // lists no service serving it, or Mail is not ready in time
          fallbackUrl={
            getMailComposerUrl(request.to, { workplaceFqdn }) ?? undefined
          }
          onComplete={handleComplete}
          onClose={handleClose}
        />
      )}
      <Snackbar
        open={isOutcomeShown}
        autoHideDuration={6000}
        onClose={(_event, reason) => {
          if (reason !== 'clickaway') setOutcomeShown(false)
        }}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        <Alert
          variant="filled"
          severity="success"
          closeText={t('contacts.form.close')}
          onClose={() => setOutcomeShown(false)}
        >
          {outcome === 'draft'
            ? t('contacts.mailComposer.draft')
            : t('contacts.mailComposer.sent')}
        </Alert>
      </Snackbar>
    </MailComposerContext.Provider>
  )
}
