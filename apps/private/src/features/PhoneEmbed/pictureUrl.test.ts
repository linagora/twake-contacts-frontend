import type {
  Contact,
  ContactEntry
} from '@common/features/Contacts/contactsTypes'
import { pictureUrlOf } from './pictureUrl'

const PICTURE = 'https://alice.example.com/public/avatar?fallback=404'

const member = (
  passthroughProps?: Contact['passthroughProps']
): ContactEntry => ({
  addressBookId: 'dab',
  contact: {
    id: 'alice',
    displayName: 'Alice Martin',
    emails: [],
    passthroughProps
  }
})

describe('pictureUrlOf', () => {
  it('gives the address of the picture of a member', () => {
    expect(pictureUrlOf(member([['photo', {}, 'uri', PICTURE]]))).toBe(PICTURE)
  })

  it('ignores the picture of a card outside of the domain book', () => {
    expect(
      pictureUrlOf({
        ...member([['photo', {}, 'uri', PICTURE]]),
        addressBookId: 'contacts'
      })
    ).toBeUndefined()
  })

  it.each([
    'http://alice.example.com/public/avatar',
    'data:image/png;base64,AAAA',
    '//alice.example.com/public/avatar'
  ])('ignores %s', value => {
    expect(pictureUrlOf(member([['photo', {}, 'uri', value]]))).toBeUndefined()
  })

  it('gives nothing for a card without a picture', () => {
    expect(pictureUrlOf(member())).toBeUndefined()
  })
})
