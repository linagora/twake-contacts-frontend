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

/**
 * Opens a new email in the composer of Twake Mail, a cozy-stack intent
 * (CREATE io.cozy.mails) shown in a dialog once signed in; in a new tab
 * (MAIL_SPA_URL) before.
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
  const createIntent = useMemo<IntentCreate | null>(() => {
    if (!platformURL || !idToken) return null
    const intents = makeIntents(platformURL, idToken)
    return (action, type, data) => intents.create(action, type, data)
  }, [platformURL, idToken])
  const [recipient, setRecipient] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<ClosedOutcome>('sent')
  const [isOutcomeShown, setOutcomeShown] = useState(false)

  const composeMail = useCallback(
    (to: string): void => {
      if (createIntent) {
        setRecipient(to)
        return
      }
      openMailComposer(to, { workplaceFqdn })
    },
    [createIntent, workplaceFqdn]
  )

  const handleResult = useCallback((document: unknown): void => {
    setRecipient(null)
    const closed = computeMailComposeOutcome(document)
    if (closed === 'cancelled') return
    setOutcome(closed)
    setOutcomeShown(true)
  }, [])

  const handleClose = useCallback((): void => setRecipient(null), [])

  const value = useMemo<MailComposer>(() => ({ composeMail }), [composeMail])

  return (
    <MailComposerContext.Provider value={value}>
      {children}
      {createIntent && recipient && (
        <IntentDialog
          open
          action={MAIL_COMPOSE_ACTION}
          type={MAIL_COMPOSE_TYPE}
          data={{ to: [recipient] }}
          title={t('contacts.mailComposer.title')}
          createIntent={createIntent}
          // Twake Mail draws its own close button, which saves the draft
          showCloseButton={false}
          loadingView={
            <MailComposerSkeleton
              data-testid="mail-composer-skeleton"
              to={recipient}
              isMobile={isMobile}
              // Closes as the close button of Mail, before Mail is there
              onClose={handleClose}
              labels={{
                title: t('contacts.mailComposer.newMessage'),
                subject: t('contacts.mailComposer.subject'),
                send: t('contacts.mailComposer.send'),
                loading: t('contacts.mailComposer.loading'),
                close: t('contacts.form.close')
              }}
            />
          }
          fallbackUrl={
            getMailComposerUrl(recipient, { workplaceFqdn }) ?? undefined
          }
          onResult={handleResult}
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
