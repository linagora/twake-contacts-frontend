import { useAppSelector } from '@common/app/hooks'
import { openMailComposer } from '@common/utils/mailSpaUrl'
import { Alert, Snackbar } from '@linagora/twake-mui'
import { useCallback, useMemo, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { MailComposerDialog } from './MailComposerDialog'
import type { MailComposeOutcome } from './mailComposeIntent'
import { useMailComposeAvailability } from './useMailComposeAvailability'
import { MailComposerContext, type MailComposer } from './useMailComposer'

type ClosedOutcome = Exclude<MailComposeOutcome, 'cancelled'>

/**
 * Opens a new email in the composer of Twake Mail, a cozy-stack intent
 * (CREATE io.cozy.mails) shown in a dialog, when an installed app serves it;
 * in a new tab (MAIL_SPA_URL) otherwise.
 */
export const MailComposerProvider: React.FC<{ children: React.ReactNode }> = ({
  children
}) => {
  const { t } = useI18n()
  const sdk = useMailComposeAvailability()
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const [recipient, setRecipient] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<ClosedOutcome>('sent')
  const [isOutcomeShown, setOutcomeShown] = useState(false)

  const composeMail = useCallback(
    (to: string): void => {
      if (sdk) {
        setRecipient(to)
        return
      }
      openMailComposer(to, { workplaceFqdn })
    },
    [sdk, workplaceFqdn]
  )

  const handleClose = useCallback((closed: MailComposeOutcome): void => {
    setRecipient(null)
    if (closed === 'cancelled') return
    setOutcome(closed)
    setOutcomeShown(true)
  }, [])

  const value = useMemo<MailComposer>(() => ({ composeMail }), [composeMail])

  return (
    <MailComposerContext.Provider value={value}>
      {children}
      {sdk && recipient && (
        <MailComposerDialog
          sdk={sdk}
          to={recipient}
          workplaceFqdn={workplaceFqdn}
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
