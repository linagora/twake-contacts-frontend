import type { ContactEntry } from '@common/features/Contacts/contactsTypes'
import { dialUrlOf } from './dialUrl'

const settings = vi.hoisted(() => ({
  PHONE_ORIGIN: undefined as string | undefined
}))
vi.mock('@common/config', () => ({ config: settings }))

const entry = (
  addressBookId: string,
  phones: string[] = [],
  extension?: string
): ContactEntry => ({
  addressBookId,
  contact: {
    id: 'c1',
    displayName: 'Alice Martin',
    emails: [],
    phones: phones.map(value => ({ type: 'work', value })),
    ...(extension
      ? {
          passthroughProps: [
            ['x-twake-phone-extension', {}, 'unknown', extension]
          ]
        }
      : {})
  }
})

describe('dialUrlOf', () => {
  beforeEach(() => {
    settings.PHONE_ORIGIN = 'https://phone.example.com'
  })

  it('carries the extension of a member before their phone number', () => {
    expect(dialUrlOf(entry('dab', ['+33 1 99 00 01 02'], '102'))).toBe(
      'https://phone.example.com/?dial=102'
    )
  })

  it.each([
    ['+33 1 99 00 01 02', '%2B33199000102'],
    ['01.99.00.01.02', '0199000102'],
    ['01/99/00/01/02', '0199000102'],
    ['0033 1-99-00-01-02', '0033199000102'],
    ['+33 (0)1 99 00 01 02', '%2B330199000102'],
    ['+44\u00a020\u20117946\u20110123', '%2B442079460123']
  ])('carries %s without its layout', (phone, dial) => {
    expect(dialUrlOf(entry('contacts', [phone]))).toBe(
      `https://phone.example.com/?dial=${dial}`
    )
  })

  it.each([
    ['a short public number, an extension for Phone', '3949'],
    ['a number with a text', '+33 1 99 00 01 02 ext. 4'],
    ['a number that is too short', '12345678'],
    ['a text', 'reception']
  ])('leaves out %s', (_, phone) => {
    expect(dialUrlOf(entry('contacts', [phone]))).toBeUndefined()
    expect(dialUrlOf(entry('contacts', [phone, '+33199000102']))).toBe(
      'https://phone.example.com/?dial=%2B33199000102'
    )
  })

  it('leaves out an extension that Phone would not read as one', () => {
    expect(dialUrlOf(entry('dab', [], '1234567'))).toBeUndefined()
  })

  it('is absent for a contact without a number', () => {
    expect(dialUrlOf(entry('contacts'))).toBeUndefined()
  })

  it('is absent without the address of Phone', () => {
    settings.PHONE_ORIGIN = undefined

    expect(dialUrlOf(entry('contacts', ['+33199000102']))).toBeUndefined()
  })
})
