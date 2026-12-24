import { useAppSelector } from '@common/app/hooks'
import { config } from '@common/config'
import { Contact, ContactEntry } from '@common/features/Contacts/contactsTypes'
import { useMailComposer } from '@common/features/MailComposer/useMailComposer'
import { openChat } from '@common/utils/chatSpaUrl'
import {
  CalendarToday,
  Discuss,
  EmailOpen,
  Icon,
  Telephone
} from '@linagora/twake-icons'
import { Button, Stack, Tooltip, useBreakpoints } from '@linagora/twake-mui'
import { useI18n } from 'twake-i18n'
import { dialUrlOf } from '../PhoneEmbed/dialUrl'
import { useCreateCalendarEvent } from './CalendarEventIntent'

export type ContactQuickActionsProps = ContactEntry

interface QuickActionButtonProps {
  icon: React.ComponentType
  label: string
  testId: string
  onClick: () => void
  disabled?: boolean
  isMobile: boolean
}

const getFirstEmail = (contact: Contact): string | undefined =>
  contact.emails[0]?.value

const getChatTarget = (contact: Contact): string | undefined =>
  contact.socialProfiles?.find(p => p.type?.toLowerCase() === 'matrix')?.value

const QuickActionButton: React.FC<QuickActionButtonProps> = ({
  icon,
  label,
  testId,
  onClick,
  disabled,
  isMobile
}) => {
  const button = (
    <Button
      variant={disabled ? 'contained' : 'ghost'}
      startIcon={!isMobile ? <Icon icon={icon} /> : undefined}
      aria-label={label}
      data-testid={testId}
      onClick={onClick}
      disabled={disabled}
    >
      {isMobile ? <Icon icon={icon} /> : label}
    </Button>
  )

  return isMobile ? (
    <Tooltip title={label}>
      <span>{button}</span>
    </Tooltip>
  ) : (
    button
  )
}

export const ContactQuickActions: React.FC<ContactQuickActionsProps> = ({
  contact,
  addressBookId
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
  const dialUrl = dialUrlOf({ addressBookId, contact })

  const actions = [
    {
      icon: EmailOpen,
      label: t('contacts.menu.sendMail'),
      testId: 'contact-mail-button',
      onClick: (): void => {
        if (firstEmail) composeMail(firstEmail)
      },
      disabled: !firstEmail
    },
    {
      icon: Discuss,
      label: t('contacts.menu.openChat'),
      testId: 'contact-chat-button',
      onClick: (): void => {
        if (chatTarget) openChat(chatTarget, { workplaceFqdn })
      },
      disabled: !chatTarget
    },
    ...(config.PHONE_ORIGIN
      ? [
          {
            icon: Telephone,
            label: t('contacts.menu.call'),
            testId: 'contact-call-button',
            onClick: (): void => {
              window.open(dialUrl, '_blank', 'noopener,noreferrer')
            },
            disabled: !dialUrl
          }
        ]
      : []),
    {
      icon: CalendarToday,
      label: t('contacts.menu.createEvent'),
      testId: 'contact-calendar-button',
      onClick: (): void => {
        if (firstEmail) createCalendarEvent?.(firstEmail)
      },
      disabled: !firstEmail
    }
  ]

  return (
    <Stack
      direction="row"
      spacing={2}
      className={isMobile ? 'u-flex-justify-center' : ''}
    >
      {actions.map(action => (
        <QuickActionButton
          key={action.testId}
          isMobile={isMobile}
          {...action}
        />
      ))}
    </Stack>
  )
}
