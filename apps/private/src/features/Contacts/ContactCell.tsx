import { config } from '@common/config'
import { ContactEntry } from '@common/features/Contacts/contactsTypes'
import {
  Chip,
  ContactPopover,
  Skeleton,
  Stack,
  Typography,
  VirtualizedTableColumn,
  VirtualizedTableRow
} from '@linagora/twake-mui'
import {
  generateMailComposerUrl,
  resolveChatSpaUrl
} from '@linagora/twake-utils'
import React from 'react'
import { useI18n } from 'twake-i18n'
import { useAppSelector } from '@common/app/hooks'
import { ContactRowActions } from './ContactRowActions'
import { ContactAvatar } from './ContactAvatar'
import { ContactNamePopover } from './ContactNamePopover'
import { useCreateCalendarEvent } from './CalendarEventIntent'

interface ContactCellProps {
  row?: VirtualizedTableRow
  column?: VirtualizedTableColumn
  cell?: unknown
}

function resolveContactMailUrl(
  email?: string,
  workplaceFqdn?: string
): string | null {
  if (!email || !config.MAIL_SPA_URL) return null
  return generateMailComposerUrl(config.MAIL_SPA_URL, [email], {
    workplaceFqdn,
    workplaceFqdnFallback: config.WORKPLACE_FQDN_FALLBACK
  })
}

function resolveContactChatUrl(
  contact: ContactEntry['contact'],
  workplaceFqdn?: string
): string | null {
  const chatTarget = contact.socialProfiles?.find(
    p => p.type?.toLowerCase() === 'matrix'
  )?.value
  if (!chatTarget || !config.CHAT_SPA_URL) return null
  return resolveChatSpaUrl(config.CHAT_SPA_URL, {
    target: chatTarget,
    workplaceFqdn,
    workplaceFqdnFallback: config.WORKPLACE_FQDN_FALLBACK
  })
}

function ContactDisplayNameCell({
  contact
}: {
  contact: ContactEntry['contact']
}): React.ReactElement {
  const { t } = useI18n()
  const createCalendarEvent = useCreateCalendarEvent()
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const firstEmail = contact.emails[0]?.value
  const mailUrl = resolveContactMailUrl(firstEmail, workplaceFqdn)
  const chatUrl = resolveContactChatUrl(contact, workplaceFqdn)

  const nameElement = (
    <Stack direction="row" spacing={2}>
      <ContactAvatar size="s" displayName={contact.displayName} />
      <Typography className="u-maw-6" noWrap>
        {contact.displayName}
      </Typography>
    </Stack>
  )

  const hasActions = [mailUrl, firstEmail, chatUrl].some(Boolean)
  if (!hasActions) {
    return nameElement
  }

  return (
    <ContactNamePopover name={contact.displayName} email={firstEmail ?? ''}>
      {nameElement}
      <ContactPopover.Actions>
        <ContactPopover.EmailAction
          url={mailUrl ?? undefined}
          disabled={!mailUrl}
        />
        <ContactPopover.CalendarAction
          onClick={() => {
            if (firstEmail) createCalendarEvent?.(firstEmail)
          }}
          disabled={!firstEmail}
          label={t('contacts.menu.createEvent')}
        />
        <ContactPopover.ChatAction
          url={chatUrl ?? undefined}
          disabled={!chatUrl}
          label={t('contacts.menu.openChat')}
        />
      </ContactPopover.Actions>
    </ContactNamePopover>
  )
}

export const ContactCell: React.FC<ContactCellProps> = ({
  row,
  column,
  cell
}) => {
  if (!row || !column) return null
  if (row.loadingMore) {
    return column.skeleton ?? <Skeleton animation="wave" variant="text" />
  }
  const { contact, addressBookId } = row as unknown as ContactEntry

  switch (column.id) {
    case 'contact.displayName':
      return <ContactDisplayNameCell contact={contact} />
    case 'contact.categories':
      return (
        <Stack direction="row" spacing={1}>
          {contact.categories?.map(category => (
            <Chip key={category} label={category} size="small" square />
          ))}
        </Stack>
      )
    case 'actions':
      return (
        <ContactRowActions contact={contact} addressBookId={addressBookId} />
      )
    default: {
      const text = typeof cell === 'string' ? cell : '—'
      return (
        <Typography className="u-maw-6" noWrap>
          {text}
        </Typography>
      )
    }
  }
}
