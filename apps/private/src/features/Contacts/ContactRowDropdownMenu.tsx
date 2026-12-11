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

const getFirstEmail = (contact: Contact): string => contact?.emails?.[0]?.value

const getChatTarget = (contact: Contact): string | undefined => {
  const matrixProfile = contact?.socialProfiles?.find(
    p => p.type?.toLowerCase() === 'matrix'
  )
  return matrixProfile?.value
}

interface MenuItemDescriptor {
  key: string
  icon: typeof Pen
  label: string
  onClick: () => void
  disabled?: boolean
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
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const { composeMail } = useMailComposer()

  const firstEmail = getFirstEmail(contact)
  const chatTarget = getChatTarget(contact)

  const runAndClose =
    (fn: () => void): (() => void) =>
    () => {
      onClose()
      fn()
    }

  const items: MenuItemDescriptor[] = [
    ...(isMobile && !readOnly && onEdit
      ? [
          {
            key: 'edit',
            icon: Pen,
            label: t('contacts.menu.edit'),
            onClick: onEdit
          }
        ]
      : []),
    {
      key: 'sendMail',
      icon: EmailOpen,
      label: t('contacts.menu.sendMail'),
      disabled: !firstEmail,
      onClick: runAndClose(() => {
        if (firstEmail) composeMail(firstEmail)
      })
    },
    ...(chatTarget
      ? [
          {
            key: 'openChat',
            icon: Discuss,
            label: t('contacts.menu.openChat'),
            onClick: runAndClose(() => openChat(chatTarget, { workplaceFqdn }))
          }
        ]
      : []),
    {
      key: 'createEvent',
      icon: CalendarToday,
      label: t('contacts.menu.createEvent'),
      disabled: !firstEmail,
      onClick: runAndClose(() => {
        if (firstEmail) createCalendarEvent?.(firstEmail)
      })
    },
    ...(!readOnly && onOpenCopyDialog
      ? [
          {
            key: 'copy',
            icon: Copy,
            label: t('contacts.copyContact.title'),
            onClick: onOpenCopyDialog
          }
        ]
      : []),
    ...(!readOnly && onOpenMoveDialog
      ? [
          {
            key: 'move',
            icon: Moveto,
            label: t('contacts.moveContact.title'),
            onClick: onOpenMoveDialog
          }
        ]
      : []),
    ...(onExport
      ? [
          {
            key: 'export',
            icon: Download,
            label: t('contacts.menu.export'),
            onClick: onExport
          }
        ]
      : []),
    ...(!readOnly
      ? [
          {
            key: 'delete',
            icon: Trash,
            label: t('contacts.menu.delete'),
            onClick: onOpenDeleteDialog
          }
        ]
      : [])
  ]

  return (
    <ActionsMenu
      ref={{ current: anchorEl }}
      open={Boolean(anchorEl)}
      onClose={onClose}
      onClick={e => e.stopPropagation()}
    >
      {items.map(item => (
        <ActionsMenuItem
          key={item.key}
          onClick={item.onClick}
          disabled={item.disabled}
        >
          <ListItemIcon>
            <Icon icon={item.icon} />
          </ListItemIcon>
          <ListItemText>{item.label}</ListItemText>
        </ActionsMenuItem>
      ))}
    </ActionsMenu>
  )
}
