import { useMemo } from 'react'
import { useStore } from 'react-redux'
import { useAppSelector } from '@common/app/hooks'
import type { RootState } from '@common/app/store'
import { ALL_CONTACTS_LISTING } from '../constants'
import { fetchListingPage } from '../services/fetchMoreContactsAsync'

export type ContactPageReader = (
  after: string | null
) => ReturnType<typeof fetchListingPage>

/**
 * Reads the contacts of every address book page after page, without storing
 * them. Null until the address books are loaded.
 */
export function useContactPageReader(): ContactPageReader | null {
  const store = useStore<RootState>()
  const userId = useAppSelector(state => state.user.userData.openpaasId)
  const booksLoaded = useAppSelector(
    ({ contacts }) => !contacts.loading && !contacts.addressBooksFailed
  )

  return useMemo(
    () =>
      userId && booksLoaded
        ? after =>
            fetchListingPage(
              store.getState().contacts,
              userId,
              ALL_CONTACTS_LISTING,
              after
            )
        : null,
    [store, userId, booksLoaded]
  )
}
