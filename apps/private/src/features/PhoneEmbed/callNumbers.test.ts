import type { Contact } from '@common/features/Contacts/contactsTypes'
import { callNumbersOf } from './callNumbers'

const alice: Contact = {
  id: 'alice',
  displayName: 'Alice Martin',
  emails: [],
  phones: [{ type: 'work', value: '+33123456789' }],
  passthroughProps: [['x-twake-phone-extension', {}, 'unknown', '102']]
}

describe('callNumbersOf', () => {
  it('gives the extension of a member first, then the phone numbers', () => {
    expect(callNumbersOf({ addressBookId: 'dab', contact: alice })).toEqual([
      { kind: 'extension', value: '102' },
      { kind: 'public', value: '+33123456789' }
    ])
  })

  it('reads the extension whatever the case of its name', () => {
    const contact: Contact = {
      ...alice,
      phones: undefined,
      passthroughProps: [['X-TWAKE-PHONE-EXTENSION', {}, 'text', ' 102 ']]
    }
    expect(callNumbersOf({ addressBookId: 'dab', contact })).toEqual([
      { kind: 'extension', value: '102' }
    ])
  })

  it('ignores the extension of a card outside of the domain book', () => {
    expect(
      callNumbersOf({ addressBookId: 'contacts', contact: alice })
    ).toEqual([{ kind: 'public', value: '+33123456789' }])
  })

  it('gives nothing for a contact without a number', () => {
    const contact: Contact = {
      id: 'bob',
      displayName: 'Bob',
      emails: [],
      phones: [{ type: null, value: ' ' }],
      passthroughProps: [['x-twake-phone-extension', {}, 'unknown', '']]
    }
    expect(callNumbersOf({ addressBookId: 'dab', contact })).toEqual([])
  })

  it('leaves out what does not fit in the message to the host', () => {
    const contact: Contact = {
      ...alice,
      phones: [
        { type: null, value: '1'.repeat(65) },
        ...Array.from({ length: 40 }, (_, i) => ({
          type: null,
          value: `+331234567${i}`
        }))
      ]
    }
    const numbers = callNumbersOf({ addressBookId: 'dab', contact })
    expect(numbers).toHaveLength(32)
    expect(numbers[1].value).toBe('+3312345670')
  })
})
