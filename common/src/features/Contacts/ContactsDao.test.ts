/**
 * @vitest-environment jsdom
 */
import {
  denormalizeContact,
  getCardProperty,
  normalizeAddressBook,
  normalizeContact
} from './transformer/ContactsTransformer'
import { api } from '@common/utils/apiUtils'
import { fetchUserById } from '@common/features/User/UserDao'
import {
  copyContact,
  deleteContact,
  exportAddressBook,
  exportContact,
  fetchAddressBooks,
  fetchAddressBookDetails,
  fetchContact,
  fetchContactForMerge,
  fetchContactsPage,
  fetchSavedContact,
  fetchSubscribableAddressBooks,
  IMPORT_FILE_NAME,
  moveContact,
  resolveAddressBookMember,
  searchContacts,
  saveContact,
  subscribeToAddressBook,
  uploadImportFile
} from './ContactsDao'
import { classifyAddressBook } from './addressBookModel'
import { formatAddress } from './contactsUtils'
import {
  AddressBookAccessLevel,
  DavAddressBookItem,
  DavContactItem,
  DavContactsResponse,
  JCalCard,
  JCalProperty,
  JCalValue
} from './davTypes'
import { AddressBook, Contact, RawAddressBook } from './contactsTypes'
import { DEFAULT_CONTACT_SORT } from './constants'
import { matchPath } from 'react-router'

vi.mock('@common/utils/apiUtils', () => ({
  api: Object.assign(vi.fn(), {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  })
}))
vi.mock('@common/features/User/UserDao', () => ({ fetchUserById: vi.fn() }))

/**
 * Synthetic data mirroring the shape of a real
 * `GET /addressbooks/<userId>/collected.json` response. Keeps the three
 * variations the server emits: `fn` last, `fn` first, and a card whose `fn`
 * is just the email address.
 */
const response: DavContactsResponse = {
  _links: { self: { href: '/addressbooks/user-1/collected.json' } },
  'dav:syncToken': 47,
  _embedded: {
    'dav:item': [
      {
        _links: {
          self: { href: '/addressbooks/user-1/collected/contact-1.vcf' }
        },
        etag: '"00000000000000000000000000000001"',
        data: [
          'vcard',
          [
            ['version', {}, 'text', '4.0'],
            ['uid', {}, 'text', 'contact-1'],
            ['email', { type: 'work' }, 'text', 'jdoe@twake.app'],
            ['fn', {}, 'text', 'jdoe@twake.app']
          ]
        ]
      },
      {
        _links: {
          self: { href: '/addressbooks/user-1/collected/contact-2.vcf' }
        },
        etag: '"00000000000000000000000000000002"',
        data: [
          'vcard',
          [
            ['version', {}, 'text', '4.0'],
            ['fn', {}, 'text', 'Jane Roe'],
            ['uid', {}, 'text', 'contact-2'],
            ['email', { type: 'work' }, 'text', 'jane.roe@example.org']
          ]
        ]
      }
    ]
  }
}

const [collectedItem, namedItem] = response._embedded?.['dav:item'] ?? []

describe('normalizeContact', () => {
  it('reads the id from the self link, not from the uid property', () => {
    expect(normalizeContact(collectedItem).id).toBe('contact-1')
  })

  it('reads properties by name whatever their order in the card', () => {
    expect(normalizeContact(namedItem)).toEqual(
      expect.objectContaining({
        id: 'contact-2',
        displayName: 'Jane Roe',
        emails: [
          {
            type: 'work',
            value: 'jane.roe@example.org',
            params: { type: 'work' }
          }
        ]
      })
    )
  })

  it.each([
    ['MAILTO:c@x.example', 'c@x.example'],
    ['Mailto:e@x.example', 'e@x.example'],
    [' d@x.example ', 'd@x.example'],
    ['mailto:g@x.example?subject=Hi', 'g@x.example'],
    ['mailto:h%40x.example', 'h@x.example'],
    ['mailto:alice@twake.example', 'alice@twake.example']
  ])('reads the address of %j', (raw, expected) => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['email', {}, 'text', raw]]]
    })
    expect(contact.emails[0].value).toBe(expected)
  })

  it('writes back an upper-case MAILTO: email without its scheme', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['email', {}, 'text', 'MAILTO:c@x.example']]]
    })
    expect(JSON.stringify(denormalizeContact(contact))).not.toMatch(/mailto/i)
  })

  it('normalizes a contact whose href is not a string', () => {
    const item: DavContactItem = {
      _links: { self: { href: 12 } },
      data: ['vcard', [['fn', {}, 'text', 'Jane Doe']]]
    }
    expect(normalizeContact(item)).toEqual(
      expect.objectContaining({ id: '', displayName: 'Jane Doe' })
    )
  })

  it('pads an N with fewer than two components', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u1/contacts/c1.vcf' } },
      data: [
        'vcard',
        [
          ['fn', {}, 'text', 'Doe'],
          ['n', {}, 'text', ['Doe']]
        ]
      ]
    })
    expect(contact.name).toEqual({
      familyName: 'Doe',
      givenName: '',
      components: ['Doe']
    })
    expect(JSON.stringify(denormalizeContact(contact))).not.toContain('null')
  })

  it('pads an empty N to empty strings', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u1/contacts/c1.vcf' } },
      data: [
        'vcard',
        [
          ['fn', {}, 'text', 'Doe'],
          ['n', {}, 'text', []]
        ]
      ]
    })
    expect(contact.name).toEqual({
      familyName: '',
      givenName: '',
      components: []
    })
  })

  it.each([
    ['TEL:+1-201-555-0123', '+1-201-555-0123'],
    ['tel:+49-30-1234', '+49-30-1234'],
    ['tel:7042;phone-context=example.com', '7042'],
    ['tel:+1-201-555-0123;ext=1234', '+1-201-555-0123;ext=1234'],
    ['tel:%2B3312', '+3312'],
    ['tel:%E0%A4%A', '%E0%A4%A'],
    ['  tel:+33 1 23  ', '+33 1 23'],
    ['(650) 555-0100', '(650) 555-0100'],
    ['50%2B', '50%2B']
  ])('reads the number of %j', (raw, expected) => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['tel', {}, 'uri', raw]]]
    })
    expect(contact.phones?.[0]?.value).toBe(expected)
  })

  it('keeps the email as display name for a collected contact', () => {
    expect(normalizeContact(collectedItem).displayName).toBe('jdoe@twake.app')
  })

  it('falls back to the id when the card carries no fn', () => {
    const withoutFn: DavContactItem = {
      ...collectedItem,
      data: ['vcard', [['version', {}, 'text', '4.0']]]
    }
    expect(normalizeContact(withoutFn).displayName).toBe('contact-1')
  })

  describe('display name without a usable FN', () => {
    const item = (...props: JCalCard[1]): DavContactItem => ({
      _links: { self: { href: '/addressbooks/u/b/file-name.vcf' } },
      data: ['vcard', [['version', {}, 'text', '4.0'], ...props]]
    })

    it.each([
      [[['n', {}, 'text', ['Martin', 'Alice', '', '', '']]], 'Alice Martin'],
      [[['n', {}, 'text', ['Martin', '', '', '', '']]], 'Martin'],
      [[['n', {}, 'text', 'Martin']], 'Martin'],
      [[['org', {}, 'text', ['Initech', 'IT']]], 'Initech'],
      [[['nickname', {}, 'text', 'Ali']], 'Ali'],
      [[['email', {}, 'text', 'mailto:a@x.example']], 'a@x.example'],
      [
        [
          ['fn', {}, 'text', ['a', 'b']],
          ['org', {}, 'text', ['Initech']]
        ],
        'Initech'
      ],
      [
        [
          ['n', {}, 'text', ['', '', '', '', '']],
          ['email', {}, 'text', 'it@initech.example']
        ],
        'it@initech.example'
      ]
    ] as [JCalCard[1], string][])('names %j %s', (props, expected) => {
      expect(normalizeContact(item(...props)).displayName).toBe(expected)
    })

    it.each([
      [['', '', 'Marie', '', ''], 'Marie'],
      [['', '', '', 'Dr.', ''], 'Dr.'],
      [['', '', '', '', 'Jr.'], 'Jr.'],
      [['', '', ['Anna', 'Maria'], '', ''], 'Anna Maria'],
      [['', '', 'Marie', 'Dr.', 'Jr.'], 'Dr. Marie Jr.'],
      [[' ', '', '\tTab\t', ' ', '...'], 'Tab ...']
    ] as [JCalCard[1][number][3], string][])(
      'names N %j from its other components',
      (n, expected) => {
        expect(normalizeContact(item(['n', {}, 'text', n])).displayName).toBe(
          expected
        )
      }
    )

    it.each(['', ' ', '\t'])('does not keep the blank FN %j as name', fn => {
      const contact = normalizeContact(
        item(['fn', {}, 'text', fn], ['org', {}, 'text', ['Initech', 'IT']])
      )
      expect(contact.displayName).toBe('Initech')
    })

    it('keeps a FN over the other properties', () => {
      const contact = normalizeContact(
        item(
          ['fn', {}, 'text', 'Dr. Alice'],
          ['n', {}, 'text', ['Martin', 'Alice', '', '', '']]
        )
      )
      expect(contact.displayName).toBe('Dr. Alice')
    })

    it('falls back to the file name for a card holding no name', () => {
      expect(
        normalizeContact({
          ...item(['fn', {}, 'text', ' ']),
          _links: { self: { href: '/addressbooks/u/b/urn:uuid:0f8b.vcf' } }
        }).displayName
      ).toBe('urn:uuid:0f8b')
    })
  })

  it('does not include optional fields when absent', () => {
    const minimal: DavContactItem = {
      ...collectedItem,
      data: ['vcard', [['version', {}, 'text', '4.0']]]
    }
    const contact = normalizeContact(minimal)
    expect(contact).toEqual({
      id: 'contact-1',
      displayName: 'contact-1',
      emails: [],
      etag: collectedItem.etag
    })
    expect(contact).not.toHaveProperty('phones')
    expect(contact).not.toHaveProperty('addresses')
    expect(contact).not.toHaveProperty('name')
    expect(contact).not.toHaveProperty('nicknames')
  })

  it('reads a tel property with uri value type', () => {
    const withTel: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['tel', { type: 'Work' }, 'uri', '0788668833']
        ]
      ]
    }
    expect(normalizeContact(withTel).phones).toEqual([
      { type: 'Work', value: '0788668833', params: { type: 'Work' } }
    ])
  })

  it('strips the tel: prefix from a tel uri', () => {
    const withTelUri: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['tel', { type: 'Work' }, 'uri', 'tel:0788668833']
        ]
      ]
    }
    expect(normalizeContact(withTelUri).phones).toEqual([
      {
        type: 'Work',
        value: '0788668833',
        params: { type: 'Work' },
        source: { valueType: 'uri', value: 'tel:0788668833' }
      }
    ])
  })

  it('reads multiple emails', () => {
    const withEmails: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['email', { type: 'Work' }, 'text', 'work@example.org'],
          ['email', { type: 'Home' }, 'text', 'home@example.org']
        ]
      ]
    }
    expect(normalizeContact(withEmails).emails).toEqual([
      { type: 'Work', value: 'work@example.org', params: { type: 'Work' } },
      { type: 'Home', value: 'home@example.org', params: { type: 'Home' } }
    ])
  })

  it('reads multiple phones', () => {
    const withPhones: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['tel', { type: 'Work' }, 'uri', '0788668833'],
          ['tel', { type: 'Home' }, 'uri', '0788668844']
        ]
      ]
    }
    expect(normalizeContact(withPhones).phones).toEqual([
      { type: 'Work', value: '0788668833', params: { type: 'Work' } },
      { type: 'Home', value: '0788668844', params: { type: 'Home' } }
    ])
  })

  it('keeps every value of a multi-valued EMAIL and TEL', () => {
    const contact = normalizeContact({
      ...collectedItem,
      data: [
        'vcard',
        [
          ['email', {}, 'text', 'a@x.example', 'f+tag@x.example'],
          ['email', {}, 'integer', 12],
          ['tel', { type: 'Work' }, 'text', '112', '(650) 555-0100'],
          ['tel', {}, 'integer', 12],
          ['tel', {}, 'integer', true]
        ]
      ]
    })
    expect(contact.emails).toEqual([
      { type: null, value: 'a@x.example' },
      { type: null, value: 'f+tag@x.example' },
      { type: null, value: '12' }
    ])
    expect(contact.phones).toEqual([
      { type: 'Work', value: '112', params: { type: 'Work' } },
      { type: 'Work', value: '(650) 555-0100', params: { type: 'Work' } },
      { type: null, value: '12' }
    ])
  })

  it('reads addresses', () => {
    const withAdr: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          [
            'adr',
            { type: 'Work' },
            'text',
            [
              '',
              'Building B',
              '10 Avenue des Champs',
              'Paris',
              '',
              '75008',
              'France'
            ]
          ]
        ]
      ]
    }
    expect(normalizeContact(withAdr).addresses).toEqual([
      {
        type: 'Work',
        poBox: '',
        extended: 'Building B',
        street: '10 Avenue des Champs',
        locality: 'Paris',
        region: '',
        postalCode: '75008',
        country: 'France',
        params: { type: 'Work' }
      }
    ])
  })

  it('reads addresses with missing trailing components', () => {
    const withShortAdr: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['adr', {}, 'text', ['', '', '1 Main St', 'Springfield']]
        ]
      ]
    }
    expect(normalizeContact(withShortAdr).addresses).toEqual([
      {
        type: null,
        poBox: '',
        extended: '',
        street: '1 Main St',
        locality: 'Springfield',
        region: '',
        postalCode: '',
        country: ''
      }
    ])
  })

  it('keeps an ADR written as a string as the street', () => {
    const contact = normalizeContact({
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['adr', {}, 'text', '1 rue de la Paix']
        ]
      ]
    })
    const address = {
      type: null,
      poBox: '',
      extended: '',
      street: '1 rue de la Paix',
      locality: '',
      region: '',
      postalCode: '',
      country: ''
    }
    expect(contact.addresses).toEqual([address])
    expect(formatAddress(address)).toBe('1 rue de la Paix')
  })

  it('ignores an ADR written as a blank string', () => {
    const contact = normalizeContact({
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['adr', {}, 'text', '   ']
        ]
      ]
    })
    expect(contact.addresses ?? []).toEqual([])
  })

  it('does not hide ADR components after the seventh', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [
          [
            'adr',
            {},
            'text',
            ['', '', '1 rue', 'Lyon', '', '69001', 'France', 'BP 12']
          ]
        ]
      ]
    })
    const [address] = contact.addresses ?? []
    expect(address.extra).toEqual(['BP 12'])
    expect(formatAddress(address)).toContain('BP 12')
  })

  it('shows the label of an ADR without components', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [
          [
            'adr',
            { type: 'HOME', label: '1 Infinite Loop\nCupertino' },
            'text',
            ['', '', '', '', '', '', '']
          ]
        ]
      ]
    })
    const [address] = contact.addresses ?? []
    expect(address.label).toBe('1 Infinite Loop\nCupertino')
    expect(formatAddress(address)).toBe('1 Infinite Loop, Cupertino')
  })

  it('shows the components of an ADR rather than its label', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [['adr', { label: 'Label text' }, 'text', ['', '', '1 rue', 'Lyon']]]
      ]
    })
    const [address] = contact.addresses ?? []
    expect(formatAddress(address)).toBe('1 rue, Lyon')
  })

  it('ignores an ADR holding neither components nor label', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [
          ['adr', { type: 'HOME', label: ' ' }, 'text', ['', '', '', '']],
          ['adr', {}, 'text', ['', '', '1 rue', 'Lyon']]
        ]
      ]
    })
    expect(contact.addresses?.map(formatAddress)).toEqual(['1 rue, Lyon'])
  })

  it('writes the label of an ADR back', () => {
    const adr: JCalProperty = [
      'adr',
      { type: 'HOME', label: '1 Infinite Loop\nCupertino' },
      'text',
      ['', '', '', '', '', '', '']
    ]
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [adr]]
    })
    expect(denormalizeContact(contact)[1]).toContainEqual(adr)
  })

  it('shows an address whose only content is after the seventh component', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [['adr', {}, 'text', ['', '', '', '', '', '', '', 'Paris']]]
      ]
    })
    const [address] = contact.addresses ?? []
    expect(formatAddress(address)).toBe('Paris')
  })

  it('reads social profiles', () => {
    const withSocial: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['socialprofile', { type: 'Skype' }, 'unknown', 'testskype'],
          ['socialprofile', { type: 'Twitter' }, 'unknown', 'testtwitter']
        ]
      ]
    }
    expect(normalizeContact(withSocial).socialProfiles).toEqual([
      { type: 'Skype', value: 'testskype', params: { type: 'Skype' } },
      { type: 'Twitter', value: 'testtwitter', params: { type: 'Twitter' } }
    ])
  })

  it('reads urls', () => {
    const withUrls: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['url', {}, 'uri', 'https://example.org'],
          ['url', {}, 'uri', 'https://example.com']
        ]
      ]
    }
    expect(normalizeContact(withUrls).urls).toEqual([
      { value: 'https://example.org' },
      { value: 'https://example.com' }
    ])
  })

  it('reads org', () => {
    const withOrg: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['org', {}, 'text', ['Acme', 'Sales']]
        ]
      ]
    }
    expect(normalizeContact(withOrg).org).toEqual({
      name: 'Acme',
      units: ['Sales']
    })
  })

  it('strips mailto: prefix from email addresses', () => {
    const withMailto: DavContactItem = {
      ...collectedItem,
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['email', { type: 'Work' }, 'text', 'mailto:test@example.org']
        ]
      ]
    }
    expect(normalizeContact(withMailto).emails).toEqual([
      { type: 'Work', value: 'test@example.org', params: { type: 'Work' } }
    ])
  })

  it('reads array components and ignores objects', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [
          ['adr', {}, 'text', ['', '', ['Line 1', 'Line 2'], { a: 1 }]],
          ['org', {}, 'text', ['Acme', ['A', 'B']]]
        ]
      ]
    } as unknown as DavContactItem)
    expect(contact.addresses?.[0].street).toBe('Line 1 Line 2')
    expect(contact.addresses?.[0].locality).toBe('')
    expect(contact.org).toMatchObject({ name: 'Acme', units: ['A B'] })
  })

  it('ignores an object org component and keeps it on save', () => {
    const org = ['org', {}, 'text', [{ a: 1 }]]
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [org]]
    } as unknown as DavContactItem)
    expect(contact).not.toHaveProperty('org')
    expect(denormalizeContact(contact)[1]).toContainEqual(org)
  })

  it('reads numeric components as text', () => {
    const contact = normalizeContact({
      ...collectedItem,
      data: ['vcard', [['adr', {}, 'text', ['', '', '', '', '', 75001, '']]]]
    })
    expect(contact.addresses?.[0].postalCode).toBe('75001')
  })

  it('reads array name components', () => {
    const contact = normalizeContact({
      ...collectedItem,
      data: [
        'vcard',
        [['n', {}, 'text', [['van der', 'Berg'], 'Jan', '', '', '']]]
      ]
    })
    expect(contact.name).toMatchObject({
      familyName: 'van der Berg',
      givenName: 'Jan',
      components: [['van der', 'Berg'], 'Jan', '', '', '']
    })
  })

  it('writes an unchanged N back as read', () => {
    const n = [
      ['van der', 'Berg'],
      'Jan',
      ['Quincy', 'Q'],
      'Dr.',
      'Jr.',
      '',
      'III'
    ]
    const contact = normalizeContact({
      ...collectedItem,
      data: ['vcard', [['n', {}, 'text', n]]]
    })
    const written = denormalizeContact(contact)[1].find(p => p[0] === 'n')
    expect(written?.[3]).toEqual(n)
  })

  it('replaces only family and given names in N', () => {
    const contact = normalizeContact({
      ...collectedItem,
      data: [
        'vcard',
        [
          [
            'n',
            {},
            'text',
            [['van der', 'Berg'], 'Jan', 'Quincy', 'Dr.', 'Jr.']
          ]
        ]
      ]
    })
    const written = denormalizeContact({
      ...contact,
      name: { ...contact.name, familyName: 'Doe', givenName: 'Jane' }
    })[1].find(p => p[0] === 'n')
    expect(written?.[3]).toEqual(['Doe', 'Jane', 'Quincy', 'Dr.', 'Jr.'])
  })

  it('normalizes a deeply nested structured component without overflowing', () => {
    let deep: JCalValue = 'x'
    for (let i = 0; i < 20000; i++) deep = [deep]
    expect(() =>
      normalizeContact({
        _links: { self: { href: '/addressbooks/u1/contacts/c1.vcf' } },
        data: ['vcard', [['n', {}, 'text', [deep]]]]
      })
    ).not.toThrow()
  })

  it('keeps a numeric BDAY', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['bday', {}, 'date', 19850412]]]
    })
    expect(contact.birthday).toBe('19850412')
    expect(contact.passthroughProps).toBeUndefined()
  })

  it('passes an unreadable BDAY through so that saving keeps it', () => {
    const bday = ['bday', {}, 'date', { year: 1985 }] as unknown as JCalProperty
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [bday]]
    })
    expect(contact.birthday).toBeUndefined()
    expect(denormalizeContact(contact)[1]).toContainEqual(bday)
  })
})

describe('getCardProperty', () => {
  it('returns null for an absent property', () => {
    expect(getCardProperty(collectedItem.data, 'tel')).toBeNull()
  })

  it('returns null for a structured property rather than an array', () => {
    const card: JCalCard = [
      'vcard',
      [['n', {}, 'text', ['Roe', 'Jane', '', '', '']]]
    ]
    expect(getCardProperty(card, 'n')).toBeNull()
  })
})

const telProperties = (card: JCalCard): JCalProperty[] =>
  card[1].filter(prop => prop[0] === 'tel')

describe('denormalizeContact', () => {
  it('builds the jCal card the DAV server expects', () => {
    const card = denormalizeContact({
      id: 'c-1',
      displayName: 'Alice Roche',
      name: { givenName: 'Alice', familyName: 'Roche' },
      categories: ['Design'],
      emails: [{ type: 'work', value: 'alice@twake.app' }],
      phones: [{ type: 'cell', value: '+336' }],
      socialProfiles: [{ type: 'matrix', value: '@alice:twake.app' }]
    })
    expect(card).toEqual([
      'vcard',
      [
        ['version', {}, 'text', '4.0'],
        ['uid', {}, 'text', 'c-1'],
        ['fn', {}, 'text', 'Alice Roche'],
        ['n', {}, 'text', ['Roche', 'Alice', '', '', '']],
        ['categories', {}, 'text', 'Design'],
        ['email', { type: 'work' }, 'text', 'alice@twake.app'],
        ['tel', { type: 'cell' }, 'text', '+336'],
        ['socialprofile', { type: 'matrix' }, 'text', '@alice:twake.app']
      ]
    ])
  })

  it('writes back the UID of a card whose file name differs from it', () => {
    const contact = normalizeContact({
      _links: {
        self: { href: '/addressbooks/u/contacts/0f8b7a6c.vcf' }
      },
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['uid', {}, 'text', '6F9E1D20-1C55-4B7A-8E42-77C1F3A0D9E4'],
          ['fn', {}, 'text', 'Jane Doe']
        ]
      ]
    })

    expect(contact.id).toBe('0f8b7a6c')
    expect(
      denormalizeContact(contact)[1].filter(prop => prop[0] === 'uid')
    ).toEqual([['uid', {}, 'text', '6F9E1D20-1C55-4B7A-8E42-77C1F3A0D9E4']])
  })

  it('keeps the uri value type of an urn:uuid UID', () => {
    const uid: JCalProperty = [
      'uid',
      {},
      'uri',
      'urn:uuid:0f8b7a6c-1234-4abc-9def-001122334455'
    ]
    const contact = normalizeContact({
      _links: {
        self: {
          href: '/addressbooks/u/contacts/0f8b7a6c-1234-4abc-9def-001122334455.vcf'
        }
      },
      data: ['vcard', [['version', {}, 'text', '4.0'], uid]]
    })

    expect(
      denormalizeContact(contact)[1].filter(prop => prop[0] === 'uid')
    ).toEqual([uid])
  })

  it('writes an unchanged TEL URI back as stored', () => {
    const stored: JCalProperty = [
      'tel',
      { type: 'work' },
      'uri',
      'tel:7042;phone-context=example.com'
    ]
    const contact = normalizeContact({
      ...collectedItem,
      data: ['vcard', [['version', {}, 'text', '4.0'], stored]]
    })

    expect(telProperties(denormalizeContact(contact))).toEqual([stored])
  })

  it('writes the readable number of a changed phone', () => {
    const card = denormalizeContact({
      id: 'c-1',
      displayName: 'Alice Roche',
      emails: [],
      phones: [
        {
          type: 'work',
          value: '7043',
          source: {
            valueType: 'uri',
            value: 'tel:7042;phone-context=example.com'
          }
        }
      ]
    })

    expect(telProperties(card)).toEqual([
      ['tel', { type: 'work' }, 'text', '7043']
    ])
  })

  it('writes every address component back in vCard order', () => {
    const address = {
      type: 'work',
      poBox: 'BP 12',
      extended: 'Building B',
      street: '10 Avenue des Champs',
      locality: 'Paris',
      region: 'IDF',
      postalCode: '75008',
      country: 'France'
    }
    const card = denormalizeContact({
      id: 'c-1',
      displayName: 'Alice Roche',
      emails: [],
      addresses: [address]
    })
    expect(card[1]).toContainEqual([
      'adr',
      { type: 'work' },
      'text',
      [
        'BP 12',
        'Building B',
        '10 Avenue des Champs',
        'Paris',
        'IDF',
        '75008',
        'France'
      ]
    ])
    expect(
      normalizeContact({ data: card, _links: { self: { href: 'c-1.vcf' } } })
        .addresses
    ).toEqual([{ ...address, params: { type: 'work' } }])
  })

  it('writes a text EMAIL back as a bare address', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/contacts/c1.vcf' } },
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['fn', {}, 'text', 'Jane Doe'],
          ['email', { type: 'home' }, 'text', 'jane@home.example']
        ]
      ]
    })
    const emails = denormalizeContact(contact)[1].filter(p => p[0] === 'email')
    expect(emails).toEqual([
      ['email', { type: 'home' }, 'text', 'jane@home.example']
    ])
  })

  it('writes a mailto: uri EMAIL back as a bare text address', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/contacts/c1.vcf' } },
      data: [
        'vcard',
        [
          ['version', {}, 'text', '4.0'],
          ['fn', {}, 'text', 'Jane Doe'],
          ['email', {}, 'uri', 'mailto:u@x.example']
        ]
      ]
    })
    const emails = denormalizeContact(contact)[1].filter(p => p[0] === 'email')
    expect(emails).toEqual([['email', {}, 'text', 'u@x.example']])
  })

  it('writes the components after the seventh back', () => {
    const address = {
      type: null,
      poBox: '',
      extended: '',
      street: '1 rue',
      locality: 'Lyon',
      region: '',
      postalCode: '69001',
      country: 'France',
      extra: ['', '12 rue de la Paix']
    }
    const card = denormalizeContact({
      id: 'c-1',
      displayName: 'Alice Roche',
      emails: [],
      addresses: [address]
    })
    expect(card[1]).toContainEqual([
      'adr',
      {},
      'text',
      ['', '', '1 rue', 'Lyon', '', '69001', 'France', '', '12 rue de la Paix']
    ])
    expect(
      normalizeContact({ data: card, _links: { self: { href: 'c-1.vcf' } } })
        .addresses
    ).toEqual([address])
  })
})

describe('formatAddress', () => {
  it('joins the components in postal order', () => {
    expect(
      formatAddress({
        type: 'work',
        poBox: '',
        extended: 'Building B',
        street: '10 Avenue des Champs',
        locality: 'Paris',
        region: '',
        postalCode: '75008',
        country: 'France'
      })
    ).toBe('Building B, 10 Avenue des Champs, 75008 Paris, France')
  })

  it('skips whitespace-only components', () => {
    expect(
      formatAddress({
        type: null,
        poBox: ' ',
        extended: '',
        street: 'Paris',
        locality: ' ',
        region: '',
        postalCode: '',
        country: ''
      })
    ).toBe('Paris')
  })

  it('trims the components', () => {
    expect(
      formatAddress({
        type: null,
        poBox: '',
        extended: '',
        street: ' 10 Rue de la Paix ',
        locality: 'Paris ',
        region: '\t',
        postalCode: ' 75002',
        country: 'France'
      })
    ).toBe('10 Rue de la Paix, 75002 Paris, France')
  })
})

describe('fetchContact', () => {
  const card: JCalCard = [
    'vcard',
    [
      ['version', {}, 'text', '4.0'],
      ['fn', {}, 'text', 'Search Own'],
      ['email', { type: 'work' }, 'text', 'own@twake.app']
    ]
  ]
  const book = {
    userId: 'bob',
    name: 'My contacts',
    contactsCount: 60,
    acl: [],
    canWrite: true
  }

  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.get).mockReturnValue({
      headers: new Headers({ ETag: '"v1"' }),
      json: () => Promise.resolve(card)
    } as unknown as ReturnType<typeof api.get>)
  })

  it('keeps the ETag of the card to guard its next update (#649)', async () => {
    const contact = await fetchContact(
      classifyAddressBook({ ...book, id: 'contacts' }, 'bob'),
      'c60'
    )

    expect(contact.etag).toBe('"v1"')
  })

  it('reads the single vCard of the contact as jCard', async () => {
    const contact = await fetchContact(
      classifyAddressBook({ ...book, id: 'contacts' }, 'bob'),
      'c60'
    )

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/bob/contacts/c60.vcf',
      { cache: 'no-store', headers: { Accept: 'application/vcard+json' } }
    )
    expect(contact).toEqual(
      expect.objectContaining({
        id: 'c60',
        displayName: 'Search Own',
        emails: [
          {
            type: 'work',
            value: 'own@twake.app',
            params: { type: 'work' }
          }
        ]
      })
    )
  })

  it('reads a domain member from the domain members book', async () => {
    await fetchContact(
      classifyAddressBook({ ...book, id: 'dab', userId: 'domain-1' }, 'bob'),
      'm1'
    )

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/domain-1/domain-members/m1.vcf',
      expect.anything()
    )
  })

  it('finds a listed contact from the route built with its id', async () => {
    const listed = normalizeContact({
      _links: { self: { href: '/addressbooks/bob/contacts/a%2Fb.vcf' } },
      data: card
    })
    const match = matchPath(
      '/contacts/:addressBookId/:contactId',
      `/contacts/contacts/${encodeURIComponent(listed.id)}`
    )
    expect(match?.params.contactId).toBe(listed.id)

    const fetched = await fetchContact(
      classifyAddressBook({ ...book, id: 'contacts' }, 'bob'),
      match?.params.contactId ?? ''
    )

    expect(fetched.id).toBe(listed.id)
    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/bob/contacts/a%2Fb.vcf',
      expect.anything()
    )
  })
})

describe('fetchContactsPage', () => {
  const card: JCalCard = ['vcard', [['fn', {}, 'text', 'Alice Roche']]]
  const book: AddressBook = classifyAddressBook(
    {
      id: 'book1',
      userId: 'u1',
      name: 'Book 1',
      contactsCount: null,
      acl: [],
      canWrite: true
    },
    'u1'
  )

  const mockResponse = (response: DavContactsResponse): void => {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.resolve(response)
    } as never)
  }

  it('reads the contacts of every address book, domain members included', async () => {
    mockResponse({
      _embedded: {
        'dav:item': [
          {
            _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
            data: card
          },
          {
            _links: {
              self: { href: '/addressbooks/d1/domain-members/c2.vcf' }
            },
            data: card
          }
        ]
      },
      next: 'cursor2'
    })

    const page = await fetchContactsPage(
      'u1',
      null,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      true
    )

    expect(api.get).toHaveBeenCalledWith('dav/contacts/u1.json', {
      searchParams: {
        domainMember: 'true',
        sort: 'fn',
        order: 'asc',
        limit: '50'
      }
    })
    expect(page.entries.map(entry => entry.addressBookId)).toStrictEqual([
      'book1',
      'dab'
    ])
    expect(page.next).toBe('cursor2')
  })

  it('keeps the other contacts of the page when an href is not a string', async () => {
    mockResponse({
      _embedded: {
        'dav:item': [
          {
            _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
            data: card
          },
          { _links: { self: { href: 12 } }, data: card }
        ]
      }
    })

    const page = await fetchContactsPage(
      'u1',
      null,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )

    expect(
      page.entries.map(entry => [entry.addressBookId, entry.contact.id])
    ).toStrictEqual([['book1', 'c1']])
  })

  it('returns the readable contacts of a page holding malformed cards', async () => {
    mockResponse({
      _embedded: {
        'dav:item': [
          {
            _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
            data: card
          },
          {
            _links: { self: { href: '/addressbooks/u1/book1/c2.vcf' } },
            data: [
              'vcard',
              [null, ['fn', {}, 'text', 'Jane Doe']]
            ] as unknown as JCalCard
          },
          {
            _links: { self: { href: '/addressbooks/u1/book1/c3.vcf' } }
          } as DavContactItem,
          {
            _links: { self: { href: '/addressbooks/u1/book1/c4.vcf' } },
            data: null as unknown as JCalCard
          },
          {
            _links: { self: { href: '/addressbooks/u1/book1/c5.vcf' } },
            data: ['vcard', ''] as unknown as JCalCard
          },
          {
            _links: { self: { href: '/addressbooks/u1/book1/c6.vcf' } },
            data: ['vcard', {}] as unknown as JCalCard
          }
        ]
      }
    })

    const page = await fetchContactsPage(
      'u1',
      book,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )

    expect(
      page.entries.map(entry => [entry.contact.id, entry.contact.displayName])
    ).toStrictEqual([
      ['c1', 'Alice Roche'],
      ['c2', 'Jane Doe'],
      ['c3', 'c3'],
      ['c4', 'c4'],
      ['c5', 'c5'],
      ['c6', 'c6']
    ])
  })

  it('skips a card that cannot be read, keeping the others of the page', async () => {
    mockResponse({
      _embedded: {
        'dav:item': [
          Object.defineProperty(
            { _links: { self: { href: '/addressbooks/u1/book1/c0.vcf' } } },
            'data',
            {
              get: () => {
                throw new Error('unreadable')
              }
            }
          ) as DavContactItem,
          {
            _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
            data: card
          }
        ]
      }
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    const page = await fetchContactsPage(
      'u1',
      book,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )

    expect(page.entries.map(entry => entry.contact.id)).toStrictEqual(['c1'])
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it.each([['.'], ['%2E'], ['..']])(
    'does not list a card named %s, which no request can address',
    async name => {
      mockResponse({
        _embedded: {
          'dav:item': [
            {
              _links: { self: { href: `/addressbooks/u1/book1/${name}` } },
              data: card
            },
            {
              _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
              data: card
            }
          ]
        }
      })

      const page = await fetchContactsPage(
        'u1',
        book,
        { after: null, sort: DEFAULT_CONTACT_SORT },
        false
      )

      expect(page.entries.map(entry => entry.contact.id)).toStrictEqual(['c1'])
    }
  )

  it('reads the contacts of every address book without the domain members', async () => {
    mockResponse({})

    await fetchContactsPage(
      'u1',
      null,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )

    expect(api.get).toHaveBeenCalledWith('dav/contacts/u1.json', {
      searchParams: {
        domainMember: 'false',
        sort: 'fn',
        order: 'asc',
        limit: '50'
      }
    })
  })

  it('reads the page of a book after the cursor, in the sort order', async () => {
    mockResponse({})

    const page = await fetchContactsPage(
      'u1',
      book,
      { after: 'cursor1', sort: { by: 'email', order: 'desc' } },
      false
    )

    expect(api.get).toHaveBeenCalledWith('dav/addressbooks/u1/book1.json', {
      searchParams: {
        sort: 'email',
        order: 'desc',
        limit: '50',
        after: 'cursor1'
      }
    })
    expect(page).toStrictEqual({ entries: [], next: null })
  })

  it('reads the domain book from its members', async () => {
    mockResponse({})

    await fetchContactsPage(
      'u1',
      { ...book, id: 'dab', userId: 'd1' },
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/d1/domain-members.json',
      { searchParams: { userId: 'u1', sort: 'fn', order: 'asc', limit: '50' } }
    )
  })
})

describe('searchContacts', () => {
  const card: JCalCard = ['vcard', [['fn', {}, 'text', 'Jane Doe']]]

  it('skips the items whose href is not a string', async () => {
    vi.mocked(api.post).mockReturnValue({
      json: () =>
        Promise.resolve({
          _embedded: {
            'dav:item': [
              {
                _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
                data: card
              },
              { _links: { self: { href: 12 } }, data: card }
            ]
          }
        })
    } as never)

    const entries = await searchContacts(
      [
        classifyAddressBook(
          {
            id: 'book1',
            userId: 'u1',
            name: 'book1',
            contactsCount: 0,
            acl: [],
            canWrite: true
          },
          'u1'
        )
      ],
      'jane'
    )

    expect(
      entries.map(entry => [entry.addressBookId, entry.contact.id])
    ).toStrictEqual([['book1', 'c1']])
  })

  it('returns the readable contacts when a card is malformed', async () => {
    vi.mocked(api.post).mockReturnValue({
      json: () =>
        Promise.resolve({
          _embedded: {
            'dav:item': [
              {
                _links: { self: { href: '/addressbooks/u1/book1/c1.vcf' } },
                data: ['vcard', [null, ['fn', {}, 'text', 'Jane Doe']]]
              },
              { _links: { self: { href: '/addressbooks/u1/book1/c2.vcf' } } },
              {
                _links: { self: { href: '/addressbooks/u1/book1/c3.vcf' } },
                data: card
              }
            ]
          }
        })
    } as never)

    const entries = await searchContacts([searchBook('book1')], 'jane')

    expect(
      entries.map(entry => [entry.contact.id, entry.contact.displayName])
    ).toStrictEqual([
      ['c1', 'Jane Doe'],
      ['c2', 'c2'],
      ['c3', 'Jane Doe']
    ])
  })

  it('leaves out the books whose id the search service refuses', async () => {
    vi.mocked(api.post).mockReturnValue({
      json: () => Promise.resolve({})
    } as never)

    await searchContacts(
      [
        searchBook('contacts'),
        searchBook("' OR '1'='1"),
        searchBook('My Book'),
        searchBook('a\u0000b'),
        searchBook(''),
        searchBook('dab', 'd1'),
        searchBook('book~1.a_b-c')
      ],
      'anna'
    )

    expect(api.post).toHaveBeenCalledWith('contacts/api/contacts/search', {
      searchParams: { limit: '30', offset: '0' },
      json: {
        query: 'anna',
        addressBooks: [
          { userId: 'u1', addressBookId: 'contacts' },
          { userId: 'd1', addressBookId: 'domain-members' },
          { userId: 'u1', addressBookId: 'book~1.a_b-c' }
        ]
      }
    })
  })

  it('sends no request when no book can be searched', async () => {
    vi.mocked(api.post).mockClear()

    const entries = await searchContacts([searchBook('My Book')], 'anna')

    expect(entries).toStrictEqual([])
    expect(api.post).not.toHaveBeenCalled()
  })
})

function searchBook(id: string, userId = 'u1'): AddressBook {
  return classifyAddressBook(
    { id, userId, name: id, contactsCount: 0, acl: [], canWrite: true },
    'u1'
  )
}

describe('getCardProperty', () => {
  it('returns null for a malformed card', () => {
    expect(getCardProperty(undefined as never, 'fn')).toBeNull()
    expect(getCardProperty(null as never, 'fn')).toBeNull()
    expect(getCardProperty(['vcard', ''] as never, 'fn')).toBeNull()
    expect(getCardProperty(['vcard', {}] as never, 'fn')).toBeNull()
    expect(getCardProperty(['vcard', [null]] as never, 'fn')).toBeNull()
  })

  it('reads a property after entries that are not properties', () => {
    expect(
      getCardProperty(
        ['vcard', [null, -1, 'x', ['fn', {}, 'text', 'Jane Doe']]] as never,
        'fn'
      )
    ).toBe('Jane Doe')
  })
})

describe('normalizeContact of a malformed card', () => {
  it('drops the entries of a card that are not properties', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u1/contacts/c1.vcf' } },
      data: [
        'vcard',
        [['fn', {}, 'text', 'Jane Doe'], -1, 'x', true, {}, null, [42]]
      ] as unknown as JCalCard
    })

    const [, properties] = denormalizeContact(contact)

    expect(contact.passthroughProps).toBeUndefined()
    expect(
      properties.every(p => Array.isArray(p) && typeof p[0] === 'string')
    ).toBe(true)
  })

  it.each([
    [['x-broken']],
    [['x-broken', {}, 'text']],
    [['x-broken', [], 'text', 'value']],
    [['x-broken', 'params', 'text', 'value']],
    [['x-broken', {}, 42, 'value']]
  ])('drops a property that does not match RFC 7095: %j', property => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u1/contacts/c1.vcf' } },
      data: [
        'vcard',
        [['fn', {}, 'text', 'Jane Doe'], property]
      ] as unknown as JCalCard
    })

    const [, properties] = denormalizeContact(contact)

    expect(contact.displayName).toBe('Jane Doe')
    expect(contact.uidProperty).toBeUndefined()
    expect(contact.passthroughProps).toBeUndefined()
    expect(properties).not.toContainEqual(property)
  })

  it('reads a property whose parameters are null as one without any', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u1/contacts/c1.vcf' } },
      data: [
        'vcard',
        [
          ['fn', {}, 'text', 'Jane Doe'],
          ['uid', null, 'text', 'id']
        ]
      ] as unknown as JCalCard
    })

    const [, properties] = denormalizeContact(contact)

    expect(contact.uidProperty).toEqual(['uid', {}, 'text', 'id'])
    expect(properties).toContainEqual(['uid', {}, 'text', 'id'])
  })
})

describe('fetchAddressBooks', () => {
  const mockBooks = (books: DavAddressBookItem[]): void => {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.resolve({ _embedded: { 'dav:addressbook': books } })
    } as never)
  }
  const book = (source: unknown): DavAddressBookItem => ({
    _links: { self: { href: '/addressbooks/u1/b1.json' } },
    'dav:name': 'Book',
    'dav:acl': ['dav:read'],
    'dav:syncToken': 1,
    'openpaas:source': source
  })

  it('reads the owner of a shared book whose source is a HAL object', async () => {
    vi.mocked(fetchUserById).mockResolvedValue({
      firstname: 'Bob',
      lastname: 'Owner'
    } as never)
    mockBooks([
      book({ _links: { self: { href: '/addressbooks/u2/b2.json' } } })
    ])

    const [shared] = await fetchAddressBooks('u1')

    expect(shared).toEqual(
      expect.objectContaining({
        id: 'b1',
        ownerId: 'u2',
        sourceBookId: 'b2',
        ownerDisplayName: 'Bob Owner'
      })
    )
  })

  it.each([[['/addressbooks/u2/b2.json']], [12], [{ foo: 'bar' }]])(
    'keeps a book whose source is malformed: %j',
    async source => {
      mockBooks([book(source)])

      const books = await fetchAddressBooks('u1')

      expect(books).toHaveLength(1)
      expect(books[0].id).toBe('b1')
      expect(books[0].ownerId).toBeUndefined()
    }
  )
})

describe('subscribeToAddressBook', () => {
  const source: RawAddressBook = {
    id: 'public1',
    userId: 'alice-id',
    name: 'Alice Public Read',
    contactsCount: 1,
    acl: ['dav:read'],
    canWrite: false
  }

  const listing = (books: unknown[]): void => {
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.resolve({ _embedded: { 'dav:addressbook': books } })
    } as unknown as ReturnType<typeof api.get>)
  }

  beforeEach(() => {
    vi.mocked(api.post).mockResolvedValue({} as never)
    vi.mocked(api.get).mockReset()
    listing([])
    vi.mocked(fetchUserById).mockReset()
  })

  it('reads the book back, as Sabre may restore a delegation with its role', async () => {
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('1-2-3-4-5')
    vi.mocked(fetchUserById).mockResolvedValue({
      firstname: 'alice',
      lastname: 'alice'
    } as never)
    listing([
      {
        _links: { self: { href: '/addressbooks/carol-id/1-2-3-4-5.json' } },
        'dav:name': 'Alice Team',
        'dav:acl': ['dav:read', 'dav:write'],
        'dav:share-access': 5,
        'openpaas:source': '/addressbooks/alice-id/team.json'
      }
    ])

    const book = await subscribeToAddressBook('carol-id', source, 'alice')

    expect(book).toEqual(
      expect.objectContaining({
        id: '1-2-3-4-5',
        name: 'Alice Team',
        canWrite: true,
        shareAccess: 5,
        ownerId: 'alice-id',
        sourceBookId: 'team',
        ownerDisplayName: 'alice alice',
        kind: 'delegated'
      })
    )
  })

  it('falls back to a read-only subscription when the book cannot be read back', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(api.get).mockImplementation(() => {
      throw new Error('network')
    })

    const book = await subscribeToAddressBook('carol-id', source, 'alice')

    expect(book).toEqual(
      expect.objectContaining({
        sourceBookId: 'public1',
        canWrite: false,
        ownerId: 'alice-id',
        kind: 'subscribed'
      })
    )
  })

  it('names the owner from the profile, as when the books are loaded', async () => {
    vi.mocked(fetchUserById).mockResolvedValue({
      firstname: 'alice',
      lastname: 'alice'
    } as never)

    const book = await subscribeToAddressBook('carol-id', source, 'alice')

    expect(fetchUserById).toHaveBeenCalledWith('alice-id')
    expect(book.ownerId).toBe('alice-id')
    expect(book.ownerDisplayName).toBe('alice alice')
  })

  it('keeps the given owner name when the profile cannot be read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(fetchUserById).mockRejectedValue(new Error('not found'))

    const book = await subscribeToAddressBook('carol-id', source, 'alice')

    expect(book.ownerDisplayName).toBe('alice')
  })

  it('keeps the given owner name when the profile has no name', async () => {
    vi.mocked(fetchUserById).mockResolvedValue({} as never)

    const book = await subscribeToAddressBook('carol-id', source, 'alice')

    expect(book.ownerDisplayName).toBe('alice')
  })
})

describe('fetchAddressBooks', () => {
  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.resolve({ _embedded: { 'dav:addressbook': [] } })
    } as unknown as ReturnType<typeof api.get>)
    vi.mocked(api).mockReset()
    vi.mocked(fetchUserById).mockResolvedValue({
      firstname: 'Bob',
      lastname: 'Martin'
    } as never)
  })

  const domainBook = (numberOfContacts: unknown): void => {
    vi.mocked(api).mockReturnValue({
      json: () =>
        Promise.resolve({
          '{DAV:}displayname': 'Domain',
          '{DAV:}acl': ['{DAV:}read'],
          '{http://open-paas.org/contacts}numberOfContacts': numberOfContacts
        })
    } as unknown as ReturnType<typeof api>)
  }

  const fetchDomainBook = async (): Promise<AddressBook | undefined> => {
    const books = await fetchAddressBooks('alice-id', [
      { domainId: 'domain-1', joinedAt: '2026-01-01' }
    ])
    return books.find(book => book.id === 'dab')
  }

  it('reads the count of the domain book', async () => {
    domainBook(12)

    expect((await fetchDomainBook())?.contactsCount).toBe(12)
  })

  it('reads the domain book from domain-members, where its contacts are listed', async () => {
    domainBook(12)

    await fetchDomainBook()

    expect(api).toHaveBeenCalledWith(
      'dav/addressbooks/domain-1/domain-members.json',
      expect.objectContaining({ method: 'PROPFIND' })
    )
    expect(api).not.toHaveBeenCalledWith(
      expect.stringContaining('/dab'),
      expect.anything()
    )
  })

  it.each(['12', 1.5, -1])(
    'reads a malformed count %p of the domain book as unknown',
    async numberOfContacts => {
      domainBook(numberOfContacts)

      expect((await fetchDomainBook())?.contactsCount).toBeNull()
    }
  )

  it('drops the books without href, as they can be neither opened nor written to', async () => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.get).mockReturnValue({
      json: () =>
        Promise.resolve({
          _embedded: {
            'dav:addressbook': [
              {
                'dav:syncToken': 1,
                numberOfContacts: 0,
                'dav:acl': ['dav:read', 'dav:write']
              },
              {
                _links: { self: { href: '/addressbooks/u1/contacts.json' } },
                'dav:name': 'My book',
                'dav:acl': ['dav:read']
              }
            ]
          }
        })
    } as unknown as ReturnType<typeof api.get>)

    const books = await fetchAddressBooks('u1')

    expect(books.map(book => book.id)).toEqual(['contacts'])
  })

  it.each([['.'], ['%2E'], ['..'], ['%2E%2E']])(
    'drops a book named %s, which no request can address',
    async name => {
      vi.mocked(api.get).mockReset()
      vi.mocked(api.get).mockReturnValue({
        json: () =>
          Promise.resolve({
            _embedded: {
              'dav:addressbook': [
                {
                  _links: { self: { href: `/addressbooks/u1/${name}.json` } },
                  'dav:acl': ['dav:read', 'dav:write']
                },
                {
                  _links: { self: { href: '/addressbooks/u1/contacts.json' } },
                  'dav:acl': ['dav:read']
                }
              ]
            }
          })
      } as unknown as ReturnType<typeof api.get>)

      const books = await fetchAddressBooks('u1')

      expect(books.map(book => book.id)).toEqual(['contacts'])
    }
  )

  it('classifies every book for the current user', async () => {
    vi.mocked(api.get).mockReturnValue({
      json: () =>
        Promise.resolve({
          _embedded: {
            'dav:addressbook': [
              {
                _links: { self: { href: '/addressbooks/me-id/contacts.json' } },
                'dav:acl': ['dav:read', 'dav:write']
              },
              {
                _links: { self: { href: '/addressbooks/me-id/family.json' } },
                'dav:acl': ['dav:read', 'dav:write']
              },
              {
                _links: { self: { href: '/addressbooks/me-id/shared.json' } },
                'dav:acl': ['dav:read'],
                'dav:share-access': 2,
                'openpaas:source': '/addressbooks/bob-id/team.json'
              },
              {
                _links: { self: { href: '/addressbooks/me-id/public.json' } },
                'dav:acl': ['dav:read'],
                'openpaas:source': '/addressbooks/bob-id/public.json'
              }
            ]
          }
        })
    } as unknown as ReturnType<typeof api.get>)

    const books = await fetchAddressBooks('me-id')

    expect(books.map(({ id, kind }) => ({ id, kind }))).toEqual([
      { id: 'contacts', kind: 'default' },
      { id: 'family', kind: 'personal' },
      { id: 'shared', kind: 'delegated' },
      { id: 'public', kind: 'subscribed' }
    ])
    expect(books[2].capabilities.addContacts).toBe(false)
  })

  describe('contacts count of a subscription to a public book', () => {
    const mockSubscription = (numberOfContacts: number | null): void => {
      vi.mocked(api.get).mockReturnValue({
        json: () =>
          Promise.resolve({
            _embedded: {
              'dav:addressbook': [
                {
                  _links: { self: { href: '/addressbooks/me-id/public.json' } },
                  'dav:acl': ['dav:read'],
                  numberOfContacts,
                  'openpaas:source': '/addressbooks/bob-id/bob-public.json'
                }
              ]
            }
          })
      } as unknown as ReturnType<typeof api.get>)
    }

    it('reads the count of the source book when the backend gives none', async () => {
      mockSubscription(null)
      domainBook(3)

      const [subscription] = await fetchAddressBooks('me-id')

      expect(subscription.contactsCount).toBe(3)
      expect(api).toHaveBeenCalledWith(
        'dav/addressbooks/bob-id/bob-public.json',
        expect.objectContaining({
          method: 'PROPFIND',
          json: {
            properties: ['{http://open-paas.org/contacts}numberOfContacts']
          }
        })
      )
    })

    it('keeps the count given by the backend', async () => {
      mockSubscription(5)

      const [subscription] = await fetchAddressBooks('me-id')

      expect(subscription.contactsCount).toBe(5)
      expect(api).not.toHaveBeenCalled()
    })

    it('keeps the count unknown when the source book cannot be read', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {})
      mockSubscription(null)
      vi.mocked(api).mockImplementation(() => {
        throw new Error('forbidden')
      })

      const [subscription] = await fetchAddressBooks('me-id')

      expect(subscription.contactsCount).toBeNull()
      expect(subscription.ownerDisplayName).toBe('Bob Martin')
    })
  })
})

describe('searchContacts', () => {
  const book = (id: string, userId: string): AddressBook =>
    classifyAddressBook(
      { id, userId, name: id, contactsCount: 0, acl: [], canWrite: false },
      'me-id'
    )

  it('searches the domain book in its members, and stores its results as the domain book', async () => {
    vi.mocked(api.post).mockReturnValue({
      json: () =>
        Promise.resolve({
          _embedded: {
            'dav:item': [
              {
                _links: {
                  self: {
                    href: '/addressbooks/domain-id/domain-members/c1.vcf'
                  }
                },
                data: ['vcard', [['fn', {}, 'text', 'Alice']]]
              },
              {
                _links: {
                  self: { href: '/addressbooks/me-id/contacts/c2.vcf' }
                },
                data: ['vcard', [['fn', {}, 'text', 'Bob']]]
              }
            ]
          }
        })
    } as unknown as ReturnType<typeof api.post>)

    const entries = await searchContacts(
      [book('contacts', 'me-id'), book('dab', 'domain-id')],
      'a'
    )

    expect(vi.mocked(api.post).mock.calls[0][1]).toEqual(
      expect.objectContaining({
        json: {
          query: 'a',
          addressBooks: [
            { userId: 'me-id', addressBookId: 'contacts' },
            { userId: 'domain-id', addressBookId: 'domain-members' }
          ]
        }
      })
    )
    expect(entries.map(entry => entry.addressBookId)).toEqual([
      'dab',
      'contacts'
    ])
  })

  it('passes the abort signal to the request', async () => {
    vi.mocked(api.post).mockReturnValue({
      json: () => Promise.resolve({})
    } as unknown as ReturnType<typeof api.post>)
    const { signal } = new AbortController()

    await searchContacts([book('contacts', 'me-id')], 'a', signal)

    expect(vi.mocked(api.post).mock.lastCall?.[1]).toEqual(
      expect.objectContaining({ signal })
    )
  })
})

describe('fetchSubscribableAddressBooks', () => {
  it('lists the books of the owner the user can read, delegated ones included', async () => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.get).mockReturnValue({
      json: () => Promise.resolve({ _embedded: { 'dav:addressbook': [] } })
    } as unknown as ReturnType<typeof api.get>)

    await fetchSubscribableAddressBooks('alice-id')

    expect(api.get).toHaveBeenCalledWith('dav/addressbooks/alice-id.json', {
      searchParams: { personal: 'true', contactsCount: 'true' },
      headers: { Accept: 'application/vcard+json' }
    })
  })
})

describe('fetchAddressBookDetails', () => {
  it('keeps the valid invites when some are malformed', async () => {
    vi.mocked(api).mockReturnValue({
      json: () =>
        Promise.resolve({
          '{DAV:}invite': [
            {
              access: 2,
              comment: null,
              href: 'mailto:a@x.example',
              inviteStatus: 2,
              principal: 'principals/users/m1'
            },
            null,
            'not an invite',
            { access: 2, inviteStatus: 2, principal: 12 },
            {
              access: 2,
              inviteStatus: 2,
              href: 12,
              principal: 'principals/users/m2'
            }
          ],
          acl: []
        })
    } as never)

    const { members } = await fetchAddressBookDetails('u1', 'b1')

    expect(members.map(m => [m.openpaasId, m.email, m.href])).toEqual([
      ['m1', 'a@x.example', 'mailto:a@x.example'],
      ['m2', '', undefined]
    ])
  })

  it('does not take a mailto: href as the id of an external member', async () => {
    vi.mocked(api).mockReturnValue({
      json: () =>
        Promise.resolve({
          '{DAV:}invite': [
            {
              access: 2,
              comment: null,
              href: 'mailto:a@x.example',
              inviteStatus: 2
            },
            { access: 2, comment: null, href: 'MAILTO:', inviteStatus: 2 },
            { access: 2, inviteStatus: 2, href: 'principals/users/m3' }
          ],
          acl: []
        })
    } as never)

    const { members } = await fetchAddressBookDetails('u1', 'b1')

    expect(
      members.map(m => [m.openpaasId, m.sid, m.name, m.email, m.href])
    ).toEqual([
      [undefined, '', 'a@x.example', 'a@x.example', 'mailto:a@x.example'],
      [undefined, '', '', '', 'MAILTO:'],
      ['m3', 'm3', 'm3', '', 'principals/users/m3']
    ])
  })

  it('lists no member when the invites are not an array', async () => {
    vi.mocked(api).mockReturnValue({
      json: () => Promise.resolve({ '{DAV:}invite': { foo: 1 }, acl: [] })
    } as never)

    const { members } = await fetchAddressBookDetails('u1', 'b1')

    expect(members).toEqual([])
  })

  it('tells whether the book is published from its own ACL', async () => {
    vi.mocked(api).mockReset()
    vi.mocked(api).mockReturnValue({
      json: () =>
        Promise.resolve({
          acl: [{ privilege: '{DAV:}read', principal: '{DAV:}authenticated' }]
        })
    } as never)

    const { isPublic } = await fetchAddressBookDetails('u1', 'b1')

    expect(isPublic).toBe(true)
    expect(api).toHaveBeenCalledTimes(1)
  })

  it('tells whether a delegated copy is published from the ACL of its source book', async () => {
    vi.mocked(api).mockReset()
    vi.mocked(api).mockImplementation(((url: string) => ({
      json: () =>
        Promise.resolve(
          url === 'dav/addressbooks/alice/source.json'
            ? {
                acl: [
                  { privilege: '{DAV:}read', principal: '{DAV:}authenticated' }
                ]
              }
            : {
                '{DAV:}invite': [],
                acl: [
                  {
                    privilege: '{DAV:}share',
                    principal: 'principals/users/bob'
                  }
                ]
              }
        )
    })) as never)

    const { isPublic } = await fetchAddressBookDetails('bob', 'copy', {
      userId: 'alice',
      bookId: 'source'
    })

    expect(isPublic).toBe(true)
    expect(api).toHaveBeenCalledWith('dav/addressbooks/alice/source.json', {
      method: 'PROPFIND',
      json: { properties: ['acl'] }
    })
  })

  it('tells a delegated copy is private when its source book is not published', async () => {
    vi.mocked(api).mockReset()
    vi.mocked(api).mockReturnValue({
      json: () => Promise.resolve({ '{DAV:}invite': [], acl: [] })
    } as never)

    const { isPublic } = await fetchAddressBookDetails('bob', 'copy', {
      userId: 'alice',
      bookId: 'source'
    })

    expect(isPublic).toBe(false)
  })
})

describe('resolveAddressBookMember', () => {
  const invited = {
    email: 'bob@open-paas.org',
    given_name: '',
    family_name: '',
    name: 'bob@open-paas.org',
    sid: 'bob-id',
    sub: 'bob-id',
    openpaasId: 'bob-id',
    role: AddressBookAccessLevel.Editor,
    href: 'mailto:bob@open-paas.org'
  }

  beforeEach(() => {
    vi.mocked(fetchUserById).mockReset()
  })

  it('completes the member with its profile, keeping its role', async () => {
    vi.mocked(fetchUserById).mockResolvedValue({
      id: 'bob-id',
      firstname: 'bob',
      lastname: 'bob',
      preferredEmail: 'bob@open-paas.org'
    } as never)

    const member = await resolveAddressBookMember(invited)

    expect(member).toMatchObject({
      name: 'bob bob',
      openpaasId: 'bob-id',
      role: AddressBookAccessLevel.Editor,
      href: 'mailto:bob@open-paas.org'
    })
  })

  it('keeps the member as invited when its profile cannot be fetched', async () => {
    vi.mocked(fetchUserById).mockRejectedValue(new Error('not found'))

    await expect(resolveAddressBookMember(invited)).resolves.toBe(invited)
  })

  it('does not look up an external member, invited by its email', async () => {
    const external = {
      ...invited,
      sid: '',
      sub: '',
      openpaasId: undefined
    }

    await expect(resolveAddressBookMember(external)).resolves.toBe(external)
    expect(fetchUserById).not.toHaveBeenCalled()
  })
})

describe('export', () => {
  const vcf = new Blob(['BEGIN:VCARD\r\nEND:VCARD\r\n'], {
    type: 'text/vcard'
  })
  const book: AddressBook = classifyAddressBook(
    {
      id: 'book1',
      userId: 'bob',
      name: 'Team',
      contactsCount: 2,
      acl: [],
      canWrite: true
    },
    'bob'
  )

  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.get).mockReturnValue({
      blob: () => Promise.resolve(vcf)
    } as unknown as ReturnType<typeof api.get>)
  })

  it('exports every contact of the book as vCard', async () => {
    await expect(exportAddressBook(book)).resolves.toBe(vcf)

    expect(api.get).toHaveBeenCalledWith('dav/addressbooks/bob/book1.json', {
      searchParams: { export: 'true' },
      headers: { Accept: 'application/vcard' }
    })
  })

  it('exports the domain book from its members collection', async () => {
    await exportAddressBook({ ...book, id: 'dab', userId: 'domain1' })

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/domain1/domain-members.json',
      expect.objectContaining({ searchParams: { export: 'true' } })
    )
  })

  it('exports a single contact as vCard', async () => {
    await expect(exportContact(book, 'a/b')).resolves.toBe(vcf)

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/bob/book1/a%2Fb.vcf',
      { cache: 'no-store', headers: { Accept: 'text/vcard' } }
    )
  })

  it('exports a listed card whose file name is percent-encoded in its href', async () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/bob/book1/a%2Fb.vcf' } },
      data: ['vcard', [['fn', {}, 'text', 'Jo']]]
    })
    await exportContact(book, contact.id)

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/bob/book1/a%2Fb.vcf',
      { cache: 'no-store', headers: { Accept: 'text/vcard' } }
    )
  })
})

describe('nickname text-list', () => {
  const withNicknames = (...values: string[]): DavContactItem =>
    ({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [
          ['fn', {}, 'text', 'Jane'],
          ['nickname', {}, 'text', ...values]
        ]
      ]
    }) as unknown as DavContactItem

  it('reads every value of a multi-valued NICKNAME', () => {
    expect(normalizeContact(withNicknames('Jo', 'JJ')).nicknames).toEqual([
      'Jo',
      'JJ'
    ])
  })

  it('writes back every value of a multi-valued NICKNAME', () => {
    const contact = normalizeContact(withNicknames('Jo', 'JJ'))
    const nickname = denormalizeContact(contact)[1].find(
      p => p[0] === 'nickname'
    )
    expect(nickname).toEqual(['nickname', {}, 'text', 'Jo', 'JJ'])
  })

  it('ignores a NICKNAME holding only empty values and keeps it as read', () => {
    const contact = normalizeContact(withNicknames(''))
    expect(contact).not.toHaveProperty('nicknames')
    expect(
      denormalizeContact(contact)[1].filter(p => p[0] === 'nickname')
    ).toEqual([['nickname', {}, 'text', '']])
  })
})

describe('DAV paths of a book whose ids need encoding', () => {
  const book = classifyAddressBook(
    {
      id: 'my book',
      userId: 'c#1',
      name: 'Team',
      contactsCount: 1,
      acl: [],
      canWrite: true
    },
    'c#1'
  )
  const ref = { userId: book.userId, addressBookId: book.id }
  const cardPath = 'dav/addressbooks/c%231/my%20book/c1.vcf'

  beforeEach(() => {
    vi.mocked(api).mockReset()
    vi.mocked(api.get).mockReset()
    vi.mocked(api.get).mockReturnValue({
      headers: new Headers(),
      blob: () => Promise.resolve(new Blob()),
      json: () => Promise.resolve(['vcard', []])
    } as unknown as ReturnType<typeof api.get>)
    vi.mocked(api.put).mockReset()
    vi.mocked(api.put).mockResolvedValue(
      new Response(null, { status: 204, headers: { ETag: '"v2"' } }) as never
    )
    vi.mocked(api.delete).mockReset()
  })

  it('encodes the user and book ids like copyContact does', async () => {
    await exportContact(book, 'c1')

    expect(api.get).toHaveBeenCalledWith(cardPath, {
      cache: 'no-store',
      headers: { Accept: 'text/vcard' }
    })
  })

  it('reads a fresh merge snapshot and sends conditional writes and deletes', async () => {
    vi.mocked(api.get).mockResolvedValue({
      headers: new Headers({ ETag: '"v1"' }),
      json: () => Promise.resolve(['vcard', [['fn', {}, 'text', 'Alex']]])
    } as unknown as Awaited<ReturnType<typeof api.get>>)
    const snapshot = await fetchContactForMerge(book, 'c1')
    expect(snapshot.etag).toBe('"v1"')
    expect(snapshot.contact.id).toBe('c1')
    expect(api.get).toHaveBeenCalledWith(cardPath, {
      headers: { Accept: 'application/vcard+json' },
      cache: 'no-store'
    })
    await saveContact(book.userId, book.id, snapshot.contact, 'update')
    await deleteContact(book.userId, book.id, 'c1', snapshot.etag)
    expect(api.put).toHaveBeenCalledWith(
      cardPath,
      expect.objectContaining({
        headers: {
          'Content-Type': 'application/vcard+json',
          'If-Match': '"v1"'
        }
      })
    )
    expect(api.delete).toHaveBeenCalledWith(cardPath, {
      headers: { 'If-Match': '"v1"' }
    })
  })

  it.each([undefined, 'W/"v1"'])(
    'refuses an unsafe merge snapshot ETag (%s)',
    async etag => {
      vi.mocked(api.get).mockResolvedValue({
        headers: new Headers(etag ? { ETag: etag } : {}),
        json: () => Promise.resolve(['vcard', []])
      } as unknown as Awaited<ReturnType<typeof api.get>>)
      await expect(fetchContactForMerge(book, 'c1')).rejects.toThrow(
        'Missing strong ETag'
      )
    }
  )

  it('addresses the same card from every call', async () => {
    await fetchContact(book, 'c1')
    await saveContact(
      book.userId,
      book.id,
      { ...normalizeContact(namedItem), id: 'c1' },
      'update'
    )
    await deleteContact(book.userId, book.id, 'c1')
    await moveContact(ref, ref, 'c1')
    await copyContact(ref, ref, 'c1')

    expect(vi.mocked(api.get).mock.calls[0][0]).toBe(cardPath)
    expect(vi.mocked(api.put).mock.calls[0][0]).toBe(cardPath)
    expect(vi.mocked(api.delete).mock.calls[0][0]).toBe(cardPath)
    expect(vi.mocked(api).mock.calls.map(([url]) => url)).toEqual([
      cardPath,
      cardPath
    ])
  })

  it.each([
    [
      '/addressbooks/c%231/my%20book/x.VCF',
      'dav/addressbooks/c%231/my%20book/x.VCF'
    ],
    [
      '/addressbooks/c%231/my%20book/abc',
      'dav/addressbooks/c%231/my%20book/abc'
    ],
    [
      '/addressbooks/c%231/my%20book/%F0%9F%98%80.VCF',
      'dav/addressbooks/c%231/my%20book/%F0%9F%98%80.VCF'
    ]
  ])(
    'addresses the listed card %s at its own href from every call (#623)',
    async (href, path) => {
      const listed = normalizeContact({
        _links: { self: { href } },
        data: namedItem.data
      })

      await fetchContact(book, listed.id)
      await exportContact(book, listed.id)
      await saveContact(book.userId, book.id, listed, 'update')
      await deleteContact(book.userId, book.id, listed.id)
      await moveContact(ref, ref, listed.id)
      await copyContact(ref, ref, listed.id)

      expect(vi.mocked(api.get).mock.calls.map(([url]) => url)).toEqual([
        path,
        path
      ])
      expect(vi.mocked(api.put).mock.calls[0][0]).toBe(path)
      expect(vi.mocked(api.delete).mock.calls[0][0]).toBe(path)
      expect(vi.mocked(api).mock.calls.map(([url]) => url)).toEqual([
        path,
        path
      ])
    }
  )

  it('moves a card under its own file name (#623)', async () => {
    const listed = normalizeContact({
      _links: { self: { href: '/addressbooks/c%231/my%20book/x.VCF' } },
      data: namedItem.data
    })

    await moveContact(ref, { ...ref, addressBookId: 'other' }, listed.id)

    expect(vi.mocked(api).mock.calls[0][1]?.headers).toEqual(
      expect.objectContaining({
        Destination: '/addressbooks/c%231/other/x.VCF'
      })
    )
  })

  it('encodes the ids of the book collection', async () => {
    await exportAddressBook(book)

    expect(api.get).toHaveBeenCalledWith(
      'dav/addressbooks/c%231/my%20book.json',
      expect.anything()
    )
  })
})

describe('normalizeAddressBook', () => {
  it('decodes the user and book ids of its href, to encode them once', () => {
    const book = normalizeAddressBook({
      _links: { self: { href: '/addressbooks/c%231/My%20Book.json' } },
      'dav:syncToken': 0
    })

    expect(book).toMatchObject({ id: 'My Book', userId: 'c#1' })
  })

  it('keeps a segment that is not a valid encoding as it is', () => {
    const book = normalizeAddressBook({
      _links: { self: { href: '/addressbooks/u1/100%.json' } },
      'dav:syncToken': 0
    })

    expect(book.id).toBe('100%')
  })
})

describe('repeated text properties', () => {
  const withProps = (...props: JCalProperty[]): Contact =>
    normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['fn', {}, 'text', 'Jane'], ...props]]
    } as unknown as DavContactItem)

  it('writes back every occurrence of the text properties', () => {
    const contact = withProps(
      ['title', { altid: '1', language: 'en' }, 'text', 'Director'],
      ['title', { altid: '1', language: 'fr' }, 'text', 'Directeur'],
      ['note', {}, 'text', ''],
      ['note', {}, 'text', 'Jane Doe'],
      ['nickname', {}, 'text', 'Jo'],
      ['nickname', {}, 'text', 'JJ'],
      ['categories', {}, 'text', 'vip'],
      ['categories', {}, 'text', 'friends'],
      ['role', {}, 'text', 'Lead'],
      ['role', { type: 'HOME' }, 'text', 'Chair'],
      ['bday', {}, 'date', '1990-04-12'],
      ['bday', {}, 'date', '--0412']
    )
    const values = denormalizeContact(contact)[1].map(p => p[3])
    const expected = [
      'Director',
      'Directeur',
      '',
      'Jane Doe',
      'Jo',
      'JJ',
      'vip',
      'friends',
      'Lead',
      'Chair',
      '1990-04-12',
      '--0412'
    ]
    expected.forEach(value => expect(values).toContain(value))
    expect(contact.note).toBe('Jane Doe')
    expect(contact.title).toBe('Director')
    expect(contact.birthday).toBe('1990-04-12')
  })

  it('keeps the parameters of an unchanged property', () => {
    const title: JCalProperty = [
      'title',
      { altid: '1', language: 'en' },
      'text',
      'Director'
    ]
    const props = denormalizeContact(withProps(title))[1]
    expect(props.filter(p => p[0] === 'title')).toEqual([title])
  })

  it('writes an edited property with the parameters of the occurrence it shows', () => {
    const contact = withProps(['note', { language: 'en' }, 'text', 'old'])
    const props = denormalizeContact({ ...contact, note: 'new' })[1]
    expect(props.filter(p => p[0] === 'note')).toEqual([
      ['note', { language: 'en' }, 'text', 'new']
    ])
  })

  it('shows the first ORG with content and keeps the others', () => {
    const blank: JCalProperty = ['org', {}, 'text', [' ', '']]
    const second: JCalProperty = ['org', {}, 'text', 'First', 'Second']
    const contact = withProps(blank, ['org', {}, 'text', 'Acme'], second)
    expect(contact.org).toEqual({ name: 'Acme', units: [] })
    const orgs = denormalizeContact(contact)[1].filter(p => p[0] === 'org')
    expect(orgs).toEqual([['org', {}, 'text', ['Acme']], blank, second])
  })

  it('shows the first FN with content and keeps its variants', () => {
    const en: JCalProperty = [
      'fn',
      { language: 'en', altid: '1' },
      'text',
      'Mei Tanaka'
    ]
    const ja: JCalProperty = [
      'fn',
      { language: 'ja', altid: '1' },
      'text',
      '田中 芽衣'
    ]
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['fn', {}, 'text', ''], en, ja]]
    } as unknown as DavContactItem)
    expect(contact.displayName).toBe('Mei Tanaka')
    const fns = denormalizeContact(contact)[1].filter(p => p[0] === 'fn')
    expect(fns).toEqual([en, ['fn', {}, 'text', ''], ja])
  })

  it('shows the FN the card prefers and writes it back with its parameters', () => {
    const fr: JCalProperty = [
      'fn',
      { altid: '1', language: 'fr' },
      'text',
      'van der Berg'
    ]
    const en: JCalProperty = [
      'fn',
      { altid: '1', language: 'en', pref: '1' },
      'text',
      'Jane Doe'
    ]
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [['version', {}, 'text', '4.0'], fr, en]]
    } as unknown as DavContactItem)
    expect(contact.displayName).toBe('Jane Doe')
    const fns = denormalizeContact(contact)[1].filter(p => p[0] === 'fn')
    expect(fns).toEqual([en, fr])
  })

  it('shows the FN with the lowest PREF', () => {
    const contact = withProps(
      ['fn', { pref: '50' }, 'text', 'Fifty'],
      ['fn', { pref: '2' }, 'text', 'Two']
    )
    expect(contact.displayName).toBe('Two')
  })

  it('keeps the first FN when none is preferred', () => {
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: [
        'vcard',
        [
          ['fn', {}, 'text', 'First'],
          ['fn', {}, 'text', 'Second']
        ]
      ]
    } as unknown as DavContactItem)
    expect(contact.displayName).toBe('First')
  })

  it('skips a preferred FN without content', () => {
    const contact = withProps(['fn', { pref: '1' }, 'text', ' '])
    expect(contact.displayName).toBe('Jane')
  })

  it('shows the TITLE the card prefers', () => {
    const contact = withProps(
      ['title', { altid: '1', language: 'fr' }, 'text', 'Directeur'],
      ['title', { altid: '1', language: 'en', pref: '1' }, 'text', 'Director']
    )
    expect(contact.title).toBe('Director')
  })

  it('keeps an unreadable FN when it is the only one', () => {
    const unreadable: JCalProperty = ['fn', {}, 'text', ['Mei Tanaka']]
    const contact = normalizeContact({
      _links: { self: { href: '/addressbooks/u/b/c.vcf' } },
      data: ['vcard', [unreadable]]
    } as unknown as DavContactItem)
    expect(contact.displayName).toBe('c')
    const fns = denormalizeContact(contact)[1].filter(p => p[0] === 'fn')
    expect(fns).toEqual([['fn', {}, 'text', 'c'], unreadable])
  })
})

describe('saveContact preconditions (#649)', () => {
  const path = 'dav/addressbooks/u1/book1/c1.vcf'
  const contact: Contact = {
    id: 'c1',
    displayName: 'Teresa Again',
    emails: [],
    etag: '"v1"'
  }
  const headersOfPut = (): Record<string, string> =>
    (vi.mocked(api.put).mock.calls[0][1] as { headers: Record<string, string> })
      .headers

  beforeEach(() => {
    vi.mocked(api.get).mockReset()
    vi.mocked(api.put).mockReset()
    vi.mocked(api.put).mockResolvedValue(new Response(null) as never)
    vi.mocked(api.get).mockResolvedValue(
      new Response(null, { headers: { ETag: '"v2"' } }) as never
    )
  })

  it('updates only the version read, with If-Match', async () => {
    await saveContact('u1', 'book1', contact, 'update')

    expect(api.put).toHaveBeenCalledWith(path, expect.anything())
    expect(headersOfPut()).toEqual({
      'Content-Type': 'application/vcard+json',
      'If-Match': '"v1"'
    })
  })

  it('guards an update with the stored ETag of the jCard read (#854)', async () => {
    vi.mocked(api.get).mockResolvedValue(
      new Response(JSON.stringify(['vcard', [['fn', {}, 'text', 'Teresa']]]), {
        headers: { ETag: '"v1-json"' }
      }) as never
    )
    const read = await fetchSavedContact('u1', 'book1', 'c1')

    await saveContact('u1', 'book1', read, 'update')

    expect(read.etag).toBe('"v1"')
    expect(headersOfPut()['If-Match']).toBe('"v1"')
  })

  it('updates a contact whose version is unknown without precondition', async () => {
    await saveContact('u1', 'book1', { ...contact, etag: undefined }, 'update')

    expect(headersOfPut()).toEqual({
      'Content-Type': 'application/vcard+json'
    })
  })

  it('creates a card only when none exists, with If-None-Match', async () => {
    await saveContact('u1', 'book1', { ...contact, etag: undefined }, 'create')

    expect(headersOfPut()).toEqual({
      'Content-Type': 'application/vcard+json',
      'If-None-Match': '*'
    })
  })

  it('resolves with the contact saved and the ETag answered by the PUT', async () => {
    vi.mocked(api.put).mockResolvedValue(
      new Response(null, { headers: { ETag: '"v3"' } }) as never
    )

    await expect(
      saveContact('u1', 'book1', contact, 'update')
    ).resolves.toEqual({ ...contact, etag: '"v3"' })
    expect(api.get).not.toHaveBeenCalled()
  })

  it('reads the saved card back, content and ETag together, when the PUT answers no ETag', async () => {
    const readBack = ['vcard', [['fn', {}, 'text', 'Teresa Meanwhile']]]
    vi.mocked(api.get).mockResolvedValue(
      new Response(JSON.stringify(readBack), {
        headers: { ETag: '"v2"' }
      }) as never
    )

    const saved = await saveContact('u1', 'book1', contact, 'update')

    expect(saved).toEqual(
      expect.objectContaining({
        id: 'c1',
        displayName: 'Teresa Meanwhile',
        etag: '"v2"'
      })
    )
    expect(api.get).toHaveBeenCalledWith(path, {
      cache: 'no-store',
      headers: { Accept: 'application/vcard+json' },
      retry: 0
    })
  })

  it('saves even when the card cannot be read back, its version then unknown', async () => {
    vi.mocked(api.get).mockRejectedValue(new Error('network'))

    await expect(
      saveContact('u1', 'book1', contact, 'update')
    ).resolves.toEqual({ ...contact, etag: undefined })
  })

  it('rejects a stale update refused by the server', async () => {
    const refused = Object.assign(new Error('Precondition Failed'), {
      response: new Response(null, { status: 412 })
    })
    vi.mocked(api.put).mockRejectedValue(refused)

    await expect(saveContact('u1', 'book1', contact, 'update')).rejects.toBe(
      refused
    )
  })
})

describe('uploadImportFile', () => {
  it('sends a fixed name rather than the name of the user file', async () => {
    vi.mocked(api.post).mockReturnValue({
      json: () => Promise.resolve({ _id: 'file1' })
    } as never)
    const file = new File(['BEGIN:VCARD'], 'Jean Dupont.vcf', {
      type: 'text/vcard'
    })

    await expect(uploadImportFile(file)).resolves.toBe('file1')

    expect(api.post).toHaveBeenCalledWith('api/files', {
      searchParams: {
        mimetype: 'text/vcard',
        name: IMPORT_FILE_NAME,
        size: String(file.size)
      },
      body: file
    })
  })
})
