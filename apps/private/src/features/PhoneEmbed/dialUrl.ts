import { config } from '@common/config'
import type { ContactEntry } from '@common/features/Contacts/contactsTypes'
import { callNumbersOf } from './callNumbers'

const LAYOUT = /[\s./()\p{Pd}\p{Cf}]/gu
// What Phone reads: 2 to 6 digits are an extension for it, and a number without
// a country code is French
const DIALABLE = {
  extension: /^\d{2,6}$/,
  public: /^(?:(?:\+|00)[1-9]\d{6,14}|0?[1-9]\d{8})$/
}

/**
 * The address that opens Twake Phone with the first number of a contact that
 * Phone can dial on its keypad.
 */
export function dialUrlOf(entry: ContactEntry): string | undefined {
  const number = callNumbersOf(entry)
    .map(({ kind, value }) => ({ kind, value: value.replace(LAYOUT, '') }))
    .find(({ kind, value }) => DIALABLE[kind].test(value))
  if (!config.PHONE_ORIGIN || !number) return undefined
  const url = new URL(config.PHONE_ORIGIN)
  url.searchParams.set('dial', number.value)
  return url.href
}
