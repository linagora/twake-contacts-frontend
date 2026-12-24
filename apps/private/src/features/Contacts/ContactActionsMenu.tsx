import {
  Button,
  IconButton,
  Stack,
  Tooltip,
  useBreakpoints
} from '@linagora/twake-mui'
import { Dots, Icon, Pen, Trash } from '@linagora/twake-icons'
import { useAppSelector } from '@common/app/hooks'
import { ErrorSnackbar } from '@common/components/Error/ErrorSnackbar'
import { selectBook } from '@common/features/Contacts/contactsSelectors'
import { Contact } from '@common/features/Contacts/contactsTypes'
import { useContactsExport } from '@common/features/Contacts/hooks/useContactsExport'
import { downloadFile, toFileName } from '@common/utils/downloadFile'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useI18n } from 'twake-i18n'
import { contactPath, editContactPath } from './contactPath'
import { ContactRowDropdownMenu } from './ContactRowDropdownMenu'
import { CopyContactDialog, MoveContactDialog } from './CopyContactDialog'
import { DeleteContactDialog } from './DeleteContactDialog'
import { useDeleteContact } from './useDeleteContact'

interface ContactActionsBarProps {
  primaryAction: React.ReactNode
  onDelete?: () => void
  readOnly?: boolean
}

export const ContactActionsBar: React.FC<ContactActionsBarProps> = ({
  primaryAction,
  onDelete,
  readOnly
}) => {
  const { t } = useI18n()

  if (readOnly) return null

  return (
    <Stack direction="row" spacing={1}>
      {primaryAction}
      {onDelete && (
        <Tooltip title={t('contacts.menu.delete')}>
          <IconButton aria-label={t('contacts.menu.delete')} onClick={onDelete}>
            <Icon icon={Trash} />
          </IconButton>
        </Tooltip>
      )}
    </Stack>
  )
}

interface ContactActionsMenuProps {
  contact: Contact
  addressBookId: string
  onDeleted?: () => void
}

type OpenDialog = 'delete' | 'copy' | 'move' | null

export const ContactActionsMenu: React.FC<ContactActionsMenuProps> = ({
  contact,
  addressBookId,
  onDeleted
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const navigate = useNavigate()
  const { exportContact } = useContactsExport()
  const book = useAppSelector(state => selectBook(state, addressBookId))
  const [openDialog, setOpenDialog] = useState<OpenDialog>(null)
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const deleteContact = useDeleteContact(addressBookId, contact)

  const isReadOnly = !book?.capabilities.editContacts

  const handleCloseDialog = (): void => setOpenDialog(null)
  const handleMenuClose = (): void => setAnchorEl(null)
  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>): void => {
    setAnchorEl(event.currentTarget)
  }
  const openDialogFromMenu = (dialog: OpenDialog) => (): void => {
    setAnchorEl(null)
    setOpenDialog(dialog)
  }

  const handleEdit = (): void => {
    void navigate(editContactPath(addressBookId, contact.id))
  }

  const handleExport = (): void => {
    setAnchorEl(null)
    if (!book) return
    exportContact(book, contact.id)
      .then(blob => downloadFile(blob, toFileName(contact.displayName, 'vcf')))
      .catch(() => setExportError(t('contacts.errors.exportContact')))
  }

  const handleDelete = async (): Promise<void> => {
    const deleted = await deleteContact()
    setOpenDialog(null)
    if (deleted) onDeleted?.()
  }

  return (
    <>
      <Stack direction="row" spacing={1}>
        <ContactActionsBar
          readOnly={isReadOnly}
          primaryAction={
            isMobile ? (
              <Tooltip title={t('contacts.menu.edit')}>
                <IconButton
                  aria-label={t('contacts.menu.edit')}
                  onClick={handleEdit}
                >
                  <Icon icon={Pen} />
                </IconButton>
              </Tooltip>
            ) : (
              <Button variant="contained" onClick={handleEdit}>
                {t('contacts.menu.edit')}
              </Button>
            )
          }
          onDelete={openDialogFromMenu('delete')}
        />
        <Tooltip title={t('contacts.menu.more')}>
          <IconButton
            aria-label={t('contacts.menu.more')}
            onClick={handleMenuOpen}
          >
            <Icon icon={Dots} />
          </IconButton>
        </Tooltip>
      </Stack>
      {anchorEl && (
        <ContactRowDropdownMenu
          contact={contact}
          addressBookId={addressBookId}
          anchorEl={anchorEl}
          onClose={handleMenuClose}
          onOpenCopyDialog={openDialogFromMenu('copy')}
          onOpenMoveDialog={openDialogFromMenu('move')}
          onOpenDeleteDialog={openDialogFromMenu('delete')}
          onExport={book ? handleExport : undefined}
          readOnly={isReadOnly}
        />
      )}
      {openDialog === 'copy' && (
        <CopyContactDialog
          contact={contact}
          addressBookId={addressBookId}
          onClose={handleCloseDialog}
        />
      )}
      {openDialog === 'move' && (
        <MoveContactDialog
          contact={contact}
          addressBookId={addressBookId}
          onClose={handleCloseDialog}
          onSuccess={destinationId =>
            void navigate(contactPath(destinationId, contact.id))
          }
        />
      )}
      {openDialog === 'delete' && (
        <DeleteContactDialog
          contact={contact}
          onClose={handleCloseDialog}
          onConfirm={() => void handleDelete()}
        />
      )}
      <ErrorSnackbar error={exportError} onClose={() => setExportError(null)} />
    </>
  )
}
