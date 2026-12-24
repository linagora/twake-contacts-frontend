import { DOMAIN_ADDRESS_BOOK_ID } from '@common/features/Contacts/constants'
import type { ContactEntry } from '@common/features/Contacts/contactsTypes'

/**
 * The address of the picture of a member. It is read from the domain book
 * only: anyone can write any address on the other cards, and loading it tells
 * that address who looks at the contact.
 */
export function pictureUrlOf({
  addressBookId,
  contact
}: ContactEntry): string | undefined {
  if (addressBookId !== DOMAIN_ADDRESS_BOOK_ID) return undefined
  return (contact.passthroughProps ?? [])
    .filter(([name]) => name.toLowerCase() === 'photo')
    .map(([, , , value]) => value)
    .find(
      (value): value is string =>
        typeof value === 'string' && value.startsWith('https://')
    )
}
