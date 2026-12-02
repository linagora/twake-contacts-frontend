import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { fetchContacts } from '@common/features/Contacts/ContactsSlice'
import { useCallback } from 'react'

/** Loads the address books of the signed-in user, once they are known. */
export function useLoadAddressBooks(): () => void {
  const dispatch = useAppDispatch()
  const openpaasId = useAppSelector(state => state.user.userData.openpaasId)
  const domains = useAppSelector(state => state.user.userData.domains)

  return useCallback(() => {
    if (openpaasId) {
      void dispatch(fetchContacts({ userId: openpaasId, domains }))
    }
  }, [dispatch, openpaasId, domains])
}

/** The last load of the address books failed: they are unknown. */
export function useAddressBooksFailed(): boolean {
  return useAppSelector(state => !!state.contacts.addressBooksFailed)
}
