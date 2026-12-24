import type { ContactPageReader } from '@common/features/Contacts/hooks/useContactPageReader'
import { stripTel } from '@common/utils/normalizeIdentity'

// France
const ASSUMED_COUNTRY_CODE = '33'
const NATIONAL_NUMBER = new RegExp(
  `^(?:\\+${ASSUMED_COUNTRY_CODE})?0([1-9]\\d{8})$`
)
const E164_NUMBER = /^\+[1-9]\d{6,14}$/

/** The international form of a number, null for an extension or a text. */
export function toE164(value: string): string | null {
  const digits = stripTel(value)
    .replace(/[\s./\p{Pd}\p{Cf}]/gu, '')
    .replace(/^00/, '+')
    .replace(/^(\+.*)\(0\)/, '$1')
    .replace(/[()]/g, '')
    .replace(NATIONAL_NUMBER, `+${ASSUMED_COUNTRY_CODE}$1`)
  return E164_NUMBER.test(digits) ? digits : null
}

/** The name of each number, null when contacts of different names share it. */
async function readNames(
  readPage: ContactPageReader
): Promise<Map<string, string | null>> {
  const names = new Map<string, string | null>()
  let after: string | null = null

  while (true) {
    const previousAfter: string | null = after
    const page = await readPage(after)
    for (const { contact } of page.entries) {
      const name = contact.unnamed ? '' : contact.displayName
      for (const { value } of contact.phones ?? []) {
        const number = toE164(value)
        if (number === null) continue
        const known = names.get(number)
        names.set(number, known === undefined || known === name ? name : null)
      }
    }
    after = page.next || null
    if (!after || after === previousAfter) return names
  }
}

/**
 * Finds the name of the contact who has a number. A card writes its numbers in
 * any form, which a search by text would miss: the first question reads every
 * contact, and the next ones use what it read.
 */
export function createNameFinder(
  readPage: ContactPageReader
): (number: string) => Promise<string | null> {
  let names: Promise<Map<string, string | null>> | null = null

  return async number => {
    const wanted = toE164(number)
    if (wanted === null) return null
    names ??= readNames(readPage).catch((error: unknown) => {
      names = null
      throw error
    })
    return (await names).get(wanted) || null
  }
}
