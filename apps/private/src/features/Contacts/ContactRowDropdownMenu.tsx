import { useChatIntent } from '@common/features/ChatIntent/ChatIntentProvider'
import {
  ActionsMenu,
  ActionsMenuItem,
  ListItemIcon,
  ListItemText,
  useBreakpoints
} from '@linagora/twake-mui'
import {
  Icon,
  Pen,
  Trash,
  EmailOpen,
  CalendarToday,
  Discuss,
  Copy,
  Download,
  Moveto
} from '@linagora/twake-icons'
import { useI18n } from 'twake-i18n'
import type { JSX } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { Contact } from '@common/features/Contacts/contactsTypes'
import { useMailComposer } from '@common/features/MailComposer/useMailComposer'
import { openChat } from '@common/utils/chatSpaUrl'
import { useCreateCalendarEvent } from './CalendarEventIntent'

interface ContactRowDropdownMenuProps {
  contact: Contact
  anchorEl: null | HTMLElement
  onClose: () => void
  onEdit?: () => void
  onOpenDeleteDialog: () => void
  onOpenCopyDialog?: () => void
  onOpenMoveDialog?: () => void
  onExport?: () => void
  readOnly?: boolean
}

const getChatTarget = (contact: Contact): string | undefined => {
  const matrixProfile = contact?.socialProfiles?.find(
    p => p.type?.toLowerCase() === 'matrix'
  )
  return matrixProfile?.value
}

function renderActionItem(
  icon: typeof Pen,
  label: string,
  onClick: (() => void) | undefined,
  disabled = false
): JSX.Element | null {
  if (!onClick) return null

  return (
    <ActionsMenuItem onClick={onClick} disabled={disabled}>
      <ListItemIcon>
        <Icon icon={icon} />
      </ListItemIcon>
      <ListItemText>{label}</ListItemText>
    </ActionsMenuItem>
  )
}

export const ContactRowDropdownMenu: React.FC<ContactRowDropdownMenuProps> = ({
  contact,
  anchorEl,
  onClose,
  onEdit,
  onOpenDeleteDialog,
  onOpenCopyDialog,
  onOpenMoveDialog,
  onExport,
  readOnly
}) => {
  const { t } = useI18n()
  const createCalendarEvent = useCreateCalendarEvent()
  const { isMobile } = useBreakpoints()
  const isMenuOpen = Boolean(anchorEl)

  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const { composeMail } = useMailComposer()

  const firstEmail = contact?.emails?.[0]?.value
  const chatTarget = getChatTarget(contact)
  const canEdit = isMobile && !readOnly
  const intent = useChatIntent(firstEmail, chatTarget, contact.displayName)

  const handleSendMail = (): void => {
    onClose()
    if (!firstEmail) return

    composeMail(firstEmail)
  }

  const handleOpenChat = (): void => {
    onClose()
    if (intent) return intent()
    if (!chatTarget) return

    openChat(chatTarget, { workplaceFqdn })
  }

  const handleCreateEvent = (): void => {
    onClose()
    if (!firstEmail) return

    createCalendarEvent?.(firstEmail)
  }

  return (
    <ActionsMenu
      ref={{ current: anchorEl }}
      open={isMenuOpen}
      onClose={onClose}
      onClick={e => e.stopPropagation()}
    >
      {canEdit && renderActionItem(Pen, t('contacts.menu.edit'), onEdit)}
      {renderActionItem(
        EmailOpen,
        t('contacts.menu.sendMail'),
        handleSendMail,
        !firstEmail
      )}
      {(intent || chatTarget) &&
        renderActionItem(Discuss, t('contacts.menu.openChat'), handleOpenChat)}
      {renderActionItem(
        CalendarToday,
        t('contacts.menu.createEvent'),
        handleCreateEvent,
        !firstEmail
      )}
      {!readOnly &&
        renderActionItem(
          Copy,
          t('contacts.copyContact.title'),
          onOpenCopyDialog
        )}
      {!readOnly &&
        renderActionItem(
          Moveto,
          t('contacts.moveContact.title'),
          onOpenMoveDialog
        )}
      {renderActionItem(Download, t('contacts.menu.export'), onExport)}
      {!readOnly &&
        renderActionItem(Trash, t('contacts.menu.delete'), onOpenDeleteDialog)}
    </ActionsMenu>
  )
}
