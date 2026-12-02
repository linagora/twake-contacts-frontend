import { ReducerCreators } from '@reduxjs/toolkit'
import { RejectedError, toRejectedError } from '@common/utils/errorUtils'
import { DomainInfo } from '@common/features/User/userDataTypes'
import { createDictionary } from '@common/utils/dictionary'
import { fetchAddressBooks } from '../ContactsDao'
import { AddressBook, ContactsState } from '../contactsTypes'

export interface FetchContactsPayload {
  userId: string
  domains?: DomainInfo[]
}

export const fetchContactsThunk = (
  create: ReducerCreators<ContactsState>
): ReturnType<
  typeof create.asyncThunk<
    AddressBook[],
    FetchContactsPayload,
    { rejectValue: RejectedError }
  >
> =>
  create.asyncThunk<
    AddressBook[],
    FetchContactsPayload,
    { rejectValue: RejectedError }
  >(
    async ({ userId, domains }, { rejectWithValue }) => {
      try {
        return await fetchAddressBooks(userId, domains)
      } catch (err) {
        return rejectWithValue(toRejectedError(err))
      }
    },
    {
      pending: state => {
        state.loading = true
        state.error = null
        state.addressBooksFailed = false
      },
      fulfilled: (state, action) => {
        state.loading = false
        state.addressBooksFailed = false
        // The listings restart from their first page with the new books, while
        // the loaded contacts stay, as the one a contact page shows
        const previousBooks = state.addressBooks
        state.addressBooks = createDictionary()
        state.listings = createDictionary()
        for (const book of action.payload) {
          state.addressBooks[book.id] = {
            ...book,
            contacts: previousBooks[book.id]?.contacts ?? []
          }
          if (book.contactsCount === 0) {
            state.listings[book.id] = {
              refs: [],
              pages: [],
              next: null,
              hasMore: false,
              loadingRequestId: null
            }
          }
        }
      },
      rejected: state => {
        state.loading = false
        // shown in place by the pages relying on the books, with a retry: a
        // page-wide error would be cleared by the next navigation. A 401 too:
        // api does not always start a sign-in, and when it does the page leaves
        state.addressBooksFailed = true
      }
    }
  )
