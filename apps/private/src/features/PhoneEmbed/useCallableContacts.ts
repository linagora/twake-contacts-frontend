import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { ALL_CONTACTS_LISTING } from '@common/features/Contacts/constants'
import {
  clearListingFailures,
  fetchMoreContacts
} from '@common/features/Contacts/ContactsSlice'
import {
  selectContactEntries,
  selectListingKeyToLoadMore
} from '@common/features/Contacts/contactsSelectors'
import type { ContactEntry } from '@common/features/Contacts/contactsTypes'
import type { CallNumber } from '@linagora/twake-embed'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  useAddressBooksFailed,
  useLoadAddressBooks
} from '../Contacts/useLoadAddressBooks'
import { callNumbersOf } from './callNumbers'

export interface CallableContact extends ContactEntry {
  numbers: CallNumber[]
}

const ROWS_AHEAD = 30

export const toCallable = (entries: ContactEntry[]): CallableContact[] =>
  entries
    .map(entry => ({ ...entry, numbers: callNumbersOf(entry) }))
    .filter(({ numbers }) => numbers.length > 0)

interface ListingState {
  booksLoading: boolean
  booksFailed: boolean
  pageLoading: boolean
  failed: boolean
  hasMore: boolean
}

function useListingState(): ListingState {
  const booksLoading = useAppSelector(state => state.contacts.loading)
  const booksFailed = useAddressBooksFailed()
  const listing = useAppSelector(
    state => state.contacts.listings[ALL_CONTACTS_LISTING]
  )
  const hasMore = useAppSelector(
    state => selectListingKeyToLoadMore(state) !== null
  )

  return {
    booksLoading,
    booksFailed,
    pageLoading: !!listing?.loadingRequestId,
    failed: booksFailed || !!listing?.failed,
    hasMore
  }
}

/** Reads pages of the listing, one at a time, as long as contacts are missing. */
function useReadMissingPages(missing: boolean, pageLoading: boolean): void {
  const dispatch = useAppDispatch()
  const userId = useAppSelector(state => state.user.userData.openpaasId)

  useEffect(() => {
    if (!userId || !missing || pageLoading) return
    void dispatch(
      fetchMoreContacts({ userId, listingKey: ALL_CONTACTS_LISTING })
    )
  }, [dispatch, userId, missing, pageLoading])
}

/**
 * The contacts that can be called, in the order of My contacts. The server
 * lists every contact, so pages are read until enough of them can be called.
 */
export function useCallableContacts(): {
  contacts: CallableContact[]
  loading: boolean
  failed: boolean
  booksFailed: boolean
  loadMore: () => void
  retry: () => void
} {
  const dispatch = useAppDispatch()
  const { booksLoading, booksFailed, pageLoading, failed, hasMore } =
    useListingState()
  const loadAddressBooks = useLoadAddressBooks()
  const entries = useAppSelector(state => selectContactEntries(state))
  const contacts = useMemo(() => toCallable(entries), [entries])
  const [wanted, setWanted] = useState(ROWS_AHEAD)

  useEffect(() => {
    loadAddressBooks()
  }, [loadAddressBooks])

  const missing =
    !booksLoading && !failed && hasMore && contacts.length < wanted

  useReadMissingPages(missing, pageLoading)

  const loadMore = useCallback(
    () => setWanted(contacts.length + ROWS_AHEAD),
    [contacts.length]
  )

  const retry = useCallback(() => {
    if (booksFailed) loadAddressBooks()
    else dispatch(clearListingFailures())
  }, [dispatch, booksFailed, loadAddressBooks])

  return {
    contacts,
    loading: !failed && (booksLoading || pageLoading || missing),
    failed,
    booksFailed,
    loadMore,
    retry
  }
}
