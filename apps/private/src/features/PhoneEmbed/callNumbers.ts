import { DOMAIN_ADDRESS_BOOK_ID } from '@common/features/Contacts/constants'
import type { ContactEntry } from '@common/features/Contacts/contactsTypes'
import type { CallNumber } from '@linagora/twake-embed'

const EXTENSION_PROPERTY = 'x-twake-phone-extension'
// twake-embed drops the whole message past these
const MAX_NUMBERS = 32
const MAX_NUMBER_LENGTH = 64

/**
 * The numbers a contact can be called at, its extension first. An extension
 * is read from the domain book only: a copy of the card in another book keeps
 * an extension that may since belong to someone else.
 */
export function callNumbersOf({
  addressBookId,
  contact
}: ContactEntry): CallNumber[] {
  const extensions =
    addressBookId === DOMAIN_ADDRESS_BOOK_ID
      ? (contact.passthroughProps ?? [])
          .filter(([name]) => name.toLowerCase() === EXTENSION_PROPERTY)
          .map(([, , , value]) => (typeof value === 'string' ? value : ''))
      : []
  const numbers: CallNumber[] = [
    ...extensions.map(value => ({ kind: 'extension' as const, value })),
    ...(contact.phones ?? []).map(({ value }) => ({
      kind: 'public' as const,
      value
    }))
  ]
  return numbers
    .map(({ kind, value }) => ({ kind, value: value.trim() }))
    .filter(({ value }) => value !== '' && value.length <= MAX_NUMBER_LENGTH)
    .slice(0, MAX_NUMBERS)
}
