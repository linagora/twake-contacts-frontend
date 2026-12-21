import type {
  Contact,
  ContactEntry
} from '@common/features/Contacts/contactsTypes'
import { isValidEmail } from '@common/utils/validation'
import {
  hasEmail,
  normalizeEmail
} from '@private/features/Contacts/ContactForm/useDuplicateEmails'
import { contactPath } from '@private/features/Contacts/contactPath'

/**
 * The intent of a new contact, declared in the manifest of the Contacts app
 * of the registry: another app (Twake Mail, Twake Calendar) asks for a new
 * contact from an e-mail address it shows. Contract: docs/intents.md
 */
export const NEW_CONTACT_INTENT = {
  action: 'CREATE',
  type: 'io.cozy.contacts'
}

/** What the client sends with the intent, read */
export interface NewContactData {
  email: string
  /** The name the client knows the address by, '' when none */
  name: string
}

/**
 * The contact the client gets once the server saved it: `url` its page in
 * Contacts, `duplicateEmails` its addresses another contact of the user had
 * already (the client warns, with a link to `url`). Closed without saving,
 * the intent is cancelled: the client gets null.
 */
export interface CreatedContact {
  id: string
  addressBookId: string
  displayName: string
  emails: string[]
  url: string
  duplicateEmails: string[]
}

/** Whether the intent is the one of a new contact (the action in any case) */
export function isNewContactIntent(action: string, type: string): boolean {
  return (
    action.toUpperCase() === NEW_CONTACT_INTENT.action &&
    type === NEW_CONTACT_INTENT.type
  )
}

const readString = (value: unknown): string | null => {
  if (value === undefined || value === null) return ''
  return typeof value === 'string' ? value.trim() : null
}

const isRecord = (data: unknown): data is Record<string, unknown> =>
  typeof data === 'object' && data !== null && !Array.isArray(data)

// A name that is the address itself is no name
const nameOf = (name: string, email: string): string =>
  name.toLowerCase() === email.toLowerCase() ? '' : name

/**
 * The new contact the client asks for: `{ email: string, name?: string }`.
 * Null when the data has another shape or the address is no e-mail address:
 * the intent then fails.
 */
export function parseNewContactData(data: unknown): NewContactData | null {
  if (!isRecord(data)) return null
  const email = readString(data.email)
  const name = readString(data.name)
  if (email === null || name === null) return null
  return isValidEmail(email) ? { email, name: nameOf(name, email) } : null
}

/**
 * The given and family names the form opens with: the first word of the name
 * and the rest. The user corrects them before saving.
 */
export function splitName(name: string): {
  givenName: string
  familyName: string
} {
  const [givenName = '', ...rest] = name.split(/\s+/).filter(Boolean)
  return { givenName, familyName: rest.join(' ') }
}

/**
 * The addresses of the new contact that another contact has already, searched
 * before it is saved (its own card, stored by an earlier save, aside). Only the client hears of them, once the user saved: the
 * form shows no warning, so the frame tells the client nothing before. A
 * search that fails finds nothing: the warning is a help.
 */
export async function findDuplicateEmails(
  search: (email: string) => Promise<ContactEntry[]>,
  emails: string[],
  /** The card of the new contact, which an earlier save may have stored */
  contactId: string
): Promise<string[]> {
  const found = await Promise.all(
    emails.map(async value => {
      const email = normalizeEmail(value)
      try {
        const entries = await search(email)
        const isDuplicate = entries.some(
          entry => entry.contact.id !== contactId && hasEmail(entry, email)
        )
        return isDuplicate ? value : null
      } catch {
        return null
      }
    })
  )
  return found.filter((email): email is string => email !== null)
}

/** The saved contact, as the client reads it (see CreatedContact) */
export function createdContact(
  addressBookId: string,
  contact: Contact,
  duplicateEmails: string[]
): CreatedContact {
  return {
    id: contact.id,
    addressBookId,
    displayName: contact.displayName,
    emails: contact.emails.map(({ value }) => value),
    url: new URL(contactPath(addressBookId, contact.id), window.location.origin)
      .href,
    duplicateEmails
  }
}
