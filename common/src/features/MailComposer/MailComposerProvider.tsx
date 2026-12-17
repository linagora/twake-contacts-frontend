import { useAppSelector } from '@common/app/hooks'
import { openMailComposer } from '@common/utils/mailSpaUrl'
import { Alert, Snackbar } from '@linagora/twake-mui'
import { useCallback, useMemo, useState } from 'react'
import { useI18n } from 'twake-i18n'
import { MailComposerDialog } from './MailComposerDialog'
import type { MailComposeOutcome } from './mailComposeIntent'
import { ReplaceMailDialog } from './ReplaceMailDialog'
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
  // A new email asked for while another is being written
  const [pending, setPending] = useState<string | null>(null)
  // Changed to start another composer in place of the one open
  const [composerKey, setComposerKey] = useState(0)
  const [outcome, setOutcome] = useState<ClosedOutcome>('sent')
  const [isOutcomeShown, setOutcomeShown] = useState(false)

  const composeMail = useCallback(
    (to: string): void => {
      if (sdk) {
        // The composer stays open beside the contacts: ask before replacing it
        if (recipient) setPending(to)
        else setRecipient(to)
        return
      }
      openMailComposer(to, { workplaceFqdn })
    },
    [sdk, workplaceFqdn, recipient]
  )

  const handleReplace = (): void => {
    setRecipient(pending)
    setComposerKey(key => key + 1)
    setPending(null)
  }

  const handleClose = useCallback(
    (closed: MailComposeOutcome): void => {
      // The email asked for while this one was being written opens now
      setRecipient(pending)
      if (pending) setComposerKey(key => key + 1)
      setPending(null)
      if (closed === 'cancelled') return
      setOutcome(closed)
      setOutcomeShown(true)
    },
    [pending]
  )

  const value = useMemo<MailComposer>(() => ({ composeMail }), [composeMail])

  return (
    <MailComposerContext.Provider value={value}>
      {children}
      {sdk && recipient && (
        <MailComposerDialog
          key={composerKey}
          sdk={sdk}
          to={recipient}
          workplaceFqdn={workplaceFqdn}
          onClose={handleClose}
        />
      )}
      <ReplaceMailDialog
        open={pending !== null}
        onCancel={() => setPending(null)}
        onConfirm={handleReplace}
      />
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
