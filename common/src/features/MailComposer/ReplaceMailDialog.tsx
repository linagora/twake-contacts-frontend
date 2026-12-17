import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle
} from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'

interface ReplaceMailDialogProps {
  open: boolean
  onCancel: () => void
  onConfirm: () => void
}

/** Asks before a new email closes the one being written. */
export const ReplaceMailDialog: React.FC<ReplaceMailDialogProps> = ({
  open,
  onCancel,
  onConfirm
}) => {
  const { t } = useI18n()
  return (
    <Dialog open={open} onClose={onCancel} size="small">
      <DialogTitle>{t('contacts.mailComposer.replace.title')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t('contacts.mailComposer.replace.body')}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" onClick={onCancel}>
          {t('contacts.mailComposer.replace.keep')}
        </Button>
        <Button variant="contained" onClick={onConfirm}>
          {t('contacts.mailComposer.replace.confirm')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
