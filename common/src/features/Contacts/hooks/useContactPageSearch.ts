import { useCallback } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { searchContactsPage, type ContactSearchPage } from '../ContactsDao'

/**
 * Searches as `useContactSearch`, one page at a time: `offset` skips the first
 * matches, and the page says whether others follow.
 */
export function useContactPageSearch(): (
  search: string,
  signal: AbortSignal,
  offset: number
) => Promise<ContactSearchPage> {
  const addressBooks = useAppSelector(state => state.contacts.addressBooks)

  return useCallback(
    (search, signal, offset) =>
      searchContactsPage(Object.values(addressBooks), search, signal, offset),
    [addressBooks]
  )
}
