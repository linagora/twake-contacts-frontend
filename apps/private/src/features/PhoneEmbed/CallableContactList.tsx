import { Icon, Telephone } from '@linagora/twake-icons'
import {
  Box,
  CircularProgress,
  IconButton,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  SearchBar,
  Stack,
  Tooltip,
  Typography
} from '@linagora/twake-mui'
import type { CallNumber } from '@linagora/twake-embed'
import { useState } from 'react'
import { useI18n } from 'twake-i18n'
import { ContactAvatar } from '../Contacts/ContactAvatar'
import { ContactsLoadErrorState } from '../Contacts/ContactsLoadErrorState'
import { pictureUrlOf } from './pictureUrl'
import {
  useCallableContacts,
  type CallableContact
} from './useCallableContacts'
import { useCallableSearch } from './useCallableSearch'

export type OnCall = (name: string, numbers: readonly CallNumber[]) => void

const LOAD_MORE_MARGIN_PX = 400

const CallableContactRow: React.FC<{
  entry: CallableContact
  onCall: OnCall
}> = ({ entry, onCall }) => {
  const { contact, numbers } = entry
  const { t } = useI18n()
  const label = t('contacts.phoneEmbed.call', { name: contact.displayName })

  return (
    <ListItem
      secondaryAction={
        <Tooltip title={label} placement="left">
          <IconButton
            aria-label={label}
            onClick={() => onCall(contact.displayName, numbers)}
          >
            <Icon icon={Telephone} aria-hidden />
          </IconButton>
        </Tooltip>
      }
    >
      <ListItemIcon>
        <ContactAvatar
          size="s"
          displayName={contact.displayName}
          src={pictureUrlOf(entry)}
        />
      </ListItemIcon>
      <ListItemText
        primary={contact.displayName}
        secondary={numbers.map(({ value }) => value).join(' · ')}
        slotProps={{ primary: { noWrap: true }, secondary: { noWrap: true } }}
      />
    </ListItem>
  )
}

interface Shown {
  contacts: CallableContact[]
  loading: boolean
  listingFailed: boolean
  emptyTextKey: string
}

/** What the list shows: the results of the search, else every contact. */
function toShown(
  listing: ReturnType<typeof useCallableContacts>,
  search: ReturnType<typeof useCallableSearch>
): Shown {
  if (!search.results) {
    return {
      contacts: listing.contacts,
      loading: listing.loading,
      listingFailed: listing.failed,
      emptyTextKey: 'contacts.phoneEmbed.empty'
    }
  }
  return {
    contacts: search.results,
    loading: search.searching,
    // A search needs the address books too
    listingFailed: listing.booksFailed,
    emptyTextKey: search.failed
      ? 'contacts.search.failed'
      : 'contacts.search.noResults'
  }
}

const CallableContactRows: React.FC<
  Shown & { onCall: OnCall; onRetry: () => void }
> = ({ contacts, loading, listingFailed, emptyTextKey, onCall, onRetry }) => {
  const { t } = useI18n()
  const empty = contacts.length === 0 && !loading && !listingFailed

  return (
    <>
      {contacts.length > 0 && (
        <List>
          {contacts.map(entry => (
            <CallableContactRow
              key={`${entry.addressBookId}/${entry.contact.id}`}
              entry={entry}
              onCall={onCall}
            />
          ))}
        </List>
      )}
      {loading && (
        <Stack className="u-flex-items-center u-p-1">
          <CircularProgress aria-label={t('contacts.search.loading')} />
        </Stack>
      )}
      {listingFailed && <ContactsLoadErrorState onRetry={onRetry} />}
      <Box role="status">
        {empty && (
          <Typography color="text.secondary" className="u-p-1 u-ta-center">
            {t(emptyTextKey)}
          </Typography>
        )}
      </Box>
    </>
  )
}

/** The contacts with an extension or a phone number, each with a call button. */
export const CallableContactList: React.FC<{ onCall: OnCall }> = ({
  onCall
}) => {
  const { t } = useI18n()
  const [query, setQuery] = useState('')
  const listing = useCallableContacts()
  const search = useCallableSearch(query)

  const handleScroll = ({
    currentTarget: { scrollHeight, scrollTop, clientHeight }
  }: React.UIEvent<HTMLElement>): void => {
    if (search.results || listing.loading) return
    if (scrollHeight - scrollTop - clientHeight < LOAD_MORE_MARGIN_PX) {
      listing.loadMore()
    }
  }

  return (
    <Stack className="u-h-100">
      <Box className="u-p-1">
        <SearchBar
          value={query}
          placeholder={t('contacts.search.placeholder')}
          onChange={event => setQuery(event.target.value)}
          onClear={() => setQuery('')}
          componentsProps={{
            inputBase: {
              inputProps: { 'aria-label': t('contacts.search.placeholder') }
            }
          }}
        />
      </Box>
      <Box
        className="u-flex-auto u-ov-auto"
        onScroll={handleScroll}
        data-testid="callable-contacts"
      >
        <CallableContactRows
          {...toShown(listing, search)}
          onCall={onCall}
          onRetry={listing.retry}
        />
      </Box>
    </Stack>
  )
}
