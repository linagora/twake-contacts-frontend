/**
 * @vitest-environment jsdom
 */
import { setupStore } from '@common/app/store'
import { createDictionary } from '@common/utils/dictionary'
import {
  aContact,
  aListing,
  aRef,
  aStoreState,
  anAddressBook
} from '@common/test/builders'
import {
  deleteContact as deleteContactDao,
  fetchAddressBooks,
  fetchContact as fetchContactDao,
  fetchContactsPage,
  fetchSavedContact,
  moveContact as moveContactDao,
  saveContact,
  subscribeToAddressBook
} from './ContactsDao'
import reducer, {
  addContactFromSearch,
  clearListingFailures,
  createContact,
  deleteContact,
  fetchContact,
  fetchContacts,
  fetchMoreContacts,
  fetchUpdatedContacts,
  moveContact,
  setContactSort,
  subscribeAddressBook,
  updateContact
} from './ContactsSlice'
import { ALL_CONTACTS_LISTING, DEFAULT_CONTACT_SORT } from './constants'
import {
  selectBook,
  selectContactEntries,
  selectListingKeyToLoadMore
} from './contactsSelectors'
import {
  AddressBookWithContacts,
  Contact,
  ContactEntry,
  ContactListing,
  ContactSort,
  ContactsState
} from './contactsTypes'

vi.mock('./ContactsDao')

// saveContact resolves with the saved card and the ETag of its new version
const savedWith =
  (etag?: string) =>
  (_userId: string, _bookId: string, contact: Contact): Promise<Contact> =>
    Promise.resolve({ ...contact, etag })

const alice = aContact({ id: 'c1', displayName: 'Alice Roche' })
const bob = aContact({ id: 'c2', displayName: 'Bob Martin' })
const carl = aContact({ id: 'c3', displayName: 'Carl Dubois' })
const dora = aContact({ id: 'c4', displayName: 'Dora Lenz' })

const makeBook = (
  id: string,
  contacts: Contact[],
  contactsCount: number | null = contacts.length
): AddressBookWithContacts => anAddressBook({ id, contacts, contactsCount })

// a listing of a single page, unless the starts of its pages are given
const makeListing = (
  refs: [string, Contact][],
  next: string | null = null,
  pages?: ContactListing['pages']
): ContactListing =>
  aListing(
    refs.map(([addressBookId, contact]) => aRef(addressBookId, contact)),
    { next, ...(pages && { pages }) }
  )

const makeStore = (
  addressBooks: Record<string, AddressBookWithContacts>,
  listings: Record<string, ContactListing> = {},
  sort: ContactSort = DEFAULT_CONTACT_SORT
): ReturnType<typeof setupStore> =>
  setupStore(aStoreState({ contacts: { addressBooks, listings, sort } }))

const getListedIds = (state: ContactsState, listingKey: string): string[] =>
  state.listings[listingKey].refs.map(ref => ref.contactId)

describe('setContactSort', () => {
  it('restarts the listings, loaded in the previous order', () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      { book1: makeListing([['book1', alice]], 'cursor') }
    )

    store.dispatch(setContactSort({ by: 'email', order: 'desc' }))

    const state = store.getState().contacts
    expect(state.sort).toStrictEqual({ by: 'email', order: 'desc' })
    expect(state.listings).toStrictEqual(createDictionary())
  })
})

describe('fetchContacts', () => {
  it('keeps the loaded contacts of the books loaded again', async () => {
    vi.mocked(fetchAddressBooks).mockResolvedValue([
      makeBook('book1', [], null)
    ])
    const store = makeStore(
      { book1: makeBook('book1', [alice]), gone: makeBook('gone', [bob]) },
      { book1: makeListing([['book1', alice]], 'cursor') }
    )

    await store.dispatch(fetchContacts({ userId: 'u1' }))

    const { addressBooks, listings } = store.getState().contacts
    expect(addressBooks.book1.contacts).toStrictEqual([alice])
    expect(addressBooks.gone).toBe(undefined)
    expect(listings.book1).toBe(undefined)
  })

  it('is loading until the address books are fetched', async () => {
    vi.mocked(fetchAddressBooks).mockResolvedValue([])
    const store = setupStore()

    expect(store.getState().contacts.loading).toBe(true)

    await store.dispatch(fetchContacts({ userId: 'bob' }))

    expect(store.getState().contacts.loading).toBe(false)
  })

  it('marks the books as failed, without a page-wide error, until loaded again', async () => {
    vi.mocked(fetchAddressBooks)
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce([makeBook('book1', [], null)])
    const store = setupStore()

    await store.dispatch(fetchContacts({ userId: 'u1' }))

    expect(store.getState().contacts.addressBooksFailed).toBe(true)
    expect(store.getState().contacts.error).toBeNull()
    expect(store.getState().contacts.loading).toBe(false)

    await store.dispatch(fetchContacts({ userId: 'u1' }))

    expect(store.getState().contacts.addressBooksFailed).toBe(false)
    expect(Object.keys(store.getState().contacts.addressBooks)).toEqual([
      'book1'
    ])
  })

  it('marks the books as failed on 401, which does not always sign in again', async () => {
    vi.mocked(fetchAddressBooks).mockRejectedValueOnce({
      response: { status: 401 }
    })
    const store = setupStore()

    await store.dispatch(fetchContacts({ userId: 'u1' }))

    expect(store.getState().contacts.addressBooksFailed).toBe(true)
    expect(store.getState().contacts.error).toBeNull()
  })

  it('lists an empty book without loading it', async () => {
    vi.mocked(fetchAddressBooks).mockResolvedValue([
      makeBook('empty', [], 0),
      makeBook('shared', [], null)
    ])
    const store = makeStore({})

    await store.dispatch(fetchContacts({ userId: 'u1' }))

    const { listings } = store.getState().contacts
    expect(listings.empty.hasMore).toBe(false)
    expect(listings.shared).toBe(undefined)
  })

  it.each(['constructor', 'toString', '__proto__'])(
    'selects no entry for the unknown book %s',
    async id => {
      vi.mocked(fetchAddressBooks).mockResolvedValue([
        makeBook('book1', [], null)
      ])
      const store = makeStore({})

      await store.dispatch(fetchContacts({ userId: 'u1' }))

      const state = store.getState()
      expect(selectBook(state, id)).toBe(undefined)
      expect(selectContactEntries(state, id, undefined)).toEqual([])
      expect(selectListingKeyToLoadMore(state, id)).toBe(id)
    }
  )

  it.each(['constructor', 'toString', '__proto__'])(
    'lists the contacts of the book %s',
    async id => {
      vi.mocked(fetchAddressBooks).mockResolvedValue([makeBook(id, [], null)])
      vi.mocked(fetchContactsPage).mockResolvedValue({
        entries: [{ addressBookId: id, contact: alice }],
        next: null
      })
      const store = makeStore({})

      await store.dispatch(fetchContacts({ userId: 'u1' }))
      await store.dispatch(fetchMoreContacts({ userId: 'u1', listingKey: id }))

      const state = store.getState()
      expect(selectBook(state, id)?.id).toBe(id)
      expect(selectContactEntries(state, id, undefined)).toEqual([
        { addressBookId: id, contact: alice }
      ])
      expect(Object.keys(state.contacts.addressBooks)).toEqual([id])
    }
  )
})

describe('address book ids', () => {
  const protoBook = makeBook('__proto__', [], 0)

  it('stores a book whose id is __proto__ as an own entry', () => {
    const books = [makeBook('b1', [], 0), protoBook]
    const state = reducer(
      undefined,
      fetchContacts.fulfilled(books, 'r0', { userId: 'u1' })
    )
    expect(Object.keys(state.addressBooks)).toStrictEqual(['b1', '__proto__'])
    expect(Object.keys(state.listings)).toStrictEqual(['b1', '__proto__'])
    expect(Object.hasOwn(state.addressBooks, '__proto__')).toBe(true)

    const next = reducer(
      state,
      addContactFromSearch({ addressBookId: 'b1', contact: alice })
    )

    // the previous state is unchanged
    expect(state.addressBooks.b1.contacts).toStrictEqual([])
    expect(next.addressBooks.b1.contacts).toStrictEqual([alice])
  })

  it('does not see an Object.prototype property as a book', () => {
    const state = reducer(
      undefined,
      fetchContacts.fulfilled([makeBook('b1', [], 0)], 'r0', { userId: 'u1' })
    )

    expect(state.addressBooks.constructor).toBe(undefined)
    expect('toString' in state.listings).toBe(false)
  })

  it('lists the contacts of a book whose id is __proto__', async () => {
    vi.mocked(fetchAddressBooks).mockResolvedValue([
      makeBook('b1', [], null),
      makeBook('__proto__', [], null)
    ])
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [
        { addressBookId: 'b1', contact: alice },
        { addressBookId: '__proto__', contact: bob }
      ],
      next: null
    })
    const store = setupStore()
    await store.dispatch(fetchContacts({ userId: 'u1' }))

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: ALL_CONTACTS_LISTING })
    )

    const { addressBooks, listings } = store.getState().contacts
    expect(addressBooks['__proto__'].contacts).toStrictEqual([bob])
    expect(listings[ALL_CONTACTS_LISTING].refs).toStrictEqual([
      { addressBookId: 'b1', contactId: 'c1' },
      { addressBookId: '__proto__', contactId: 'c2' }
    ])
  })
})

describe('fetchContact', () => {
  it('adds a contact missing from the loaded pages of its book', async () => {
    vi.mocked(fetchContactDao).mockResolvedValue(bob)
    const store = makeStore({ book1: makeBook('book1', [alice]) })

    await store.dispatch(
      fetchContact({ addressBookId: 'book1', contactId: 'c2' })
    )

    const { contacts } = store.getState().contacts.addressBooks.book1
    expect(contacts.map(contact => contact.id)).toStrictEqual(['c1', 'c2'])
    expect(fetchContactDao).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'book1', userId: 'u1' }),
      'c2'
    )
  })

  it('does not request a contact already loaded', async () => {
    vi.mocked(fetchContactDao).mockClear()
    const store = makeStore({ book1: makeBook('book1', [alice]) })

    await store.dispatch(
      fetchContact({ addressBookId: 'book1', contactId: 'c1' })
    )

    expect(fetchContactDao).not.toHaveBeenCalled()
  })

  it('leaves the book unchanged when the contact cannot be fetched', async () => {
    vi.mocked(fetchContactDao).mockRejectedValue(new Error('Not found'))
    const store = makeStore({ book1: makeBook('book1', []) })

    await store.dispatch(
      fetchContact({ addressBookId: 'book1', contactId: 'gone' })
    )

    const state = store.getState().contacts
    expect(state.addressBooks.book1.contacts).toStrictEqual([])
    expect(state.error).toBeNull()
  })
})

describe('fetchMoreContacts', () => {
  it('requests the domain members only with the domain book', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({ entries: [], next: null })
    const store = makeStore({
      book1: makeBook('book1', []),
      dab: makeBook('dab', [])
    })

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: ALL_CONTACTS_LISTING })
    )

    expect(fetchContactsPage).toHaveBeenLastCalledWith(
      'u1',
      null,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      true
    )
  })

  it('ignores a request while the same listing is already loading', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [{ addressBookId: 'book1', contact: bob }],
      next: null
    })
    const store = makeStore({ book1: makeBook('book1', []) })

    await Promise.all([
      store.dispatch(fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })),
      store.dispatch(fetchMoreContacts({ userId: 'u1', listingKey: 'book1' }))
    ])

    expect(fetchContactsPage).toHaveBeenCalledTimes(1)
  })

  it('appends the page read from the cursor without repeating a contact', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [
        { addressBookId: 'book1', contact: alice },
        { addressBookId: 'book1', contact: bob }
      ],
      next: 'cursor2'
    })
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      { book1: makeListing([['book1', alice]], 'cursor1') }
    )

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )

    expect(fetchContactsPage).toHaveBeenLastCalledWith(
      'u1',
      expect.objectContaining({ id: 'book1' }),
      { after: 'cursor1', sort: DEFAULT_CONTACT_SORT },
      false
    )
    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1', 'c2'])
    expect(state.listings.book1.next).toBe('cursor2')
    expect(state.listings.book1.pages).toStrictEqual([
      { after: null, refIndex: 0 },
      { after: 'cursor1', refIndex: 1 }
    ])
    expect(state.listings.book1.hasMore).toBe(true)
  })

  it('lists a contact repeated inside one page once', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [
        { addressBookId: 'book1', contact: alice },
        { addressBookId: 'book1', contact: bob },
        { addressBookId: 'book1', contact: alice }
      ],
      next: null
    })
    const store = makeStore({ book1: makeBook('book1', []) })

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )

    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1', 'c2'])
    expect(
      state.addressBooks.book1.contacts.map(contact => contact.id)
    ).toStrictEqual(['c1', 'c2'])
  })

  it('leaves out the contacts of address books it does not list', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [
        { addressBookId: 'book1', contact: alice },
        { addressBookId: 'group-book', contact: bob }
      ],
      next: null
    })
    const store = makeStore({ book1: makeBook('book1', []) })

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: ALL_CONTACTS_LISTING })
    )

    expect(fetchContactsPage).toHaveBeenLastCalledWith(
      'u1',
      null,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )
    expect(
      getListedIds(store.getState().contacts, ALL_CONTACTS_LISTING)
    ).toStrictEqual(['c1'])
  })

  it('ignores a page that comes back after the books were loaded again', async () => {
    type Page = Awaited<ReturnType<typeof fetchContactsPage>>
    const resolvePages: ((page: Page) => void)[] = []
    vi.mocked(fetchContactsPage).mockImplementation(
      () => new Promise<Page>(resolve => resolvePages.push(resolve))
    )
    vi.mocked(fetchAddressBooks).mockResolvedValue([
      makeBook('book1', [], null)
    ])
    const store = makeStore({ book1: makeBook('book1', []) })

    const stalePage = store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )
    await store.dispatch(fetchContacts({ userId: 'u1' }))
    const freshPage = store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )
    resolvePages[0]({
      entries: [{ addressBookId: 'book1', contact: alice }],
      next: null
    })
    await stalePage

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([])

    resolvePages[1]({
      entries: [{ addressBookId: 'book1', contact: bob }],
      next: null
    })
    await freshPage

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c2'
    ])
  })

  it('restarts a listing whose cursor is rejected from its first page', async () => {
    vi.mocked(fetchContactsPage).mockRejectedValue({
      response: { status: 400 },
      message: 'Bad cursor'
    })
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      { book1: makeListing([['book1', alice]], 'stale') }
    )

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )

    const state = store.getState().contacts
    expect(state.listings.book1).toEqual(
      expect.objectContaining({ refs: [], next: null, hasMore: true })
    )
    expect(state.error).toBe(null)
  })

  it('stops a restarted listing whose cursor is rejected again', async () => {
    vi.mocked(fetchContactsPage).mockRejectedValue({
      response: { status: 400 },
      message: 'Bad cursor'
    })
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      {
        book1: {
          ...makeListing([['book1', alice]], 'stale'),
          restarted: true
        }
      }
    )

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )

    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1'])
    expect(state.listings.book1.failed).toBe(true)
    expect(state.error).toBeNull()
  })

  it('stops a listing whose page fails without completing it nor raising a page-wide error', async () => {
    vi.mocked(fetchContactsPage).mockRejectedValue({
      response: { status: 400 },
      message: 'Bad request'
    })
    const store = makeStore({ book1: makeBook('book1', []) })

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )
    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )

    const state = store.getState().contacts
    expect(state.listings.book1).toEqual(
      expect.objectContaining({ refs: [], hasMore: true, failed: true })
    )
    expect(state.error).toBeNull()
    expect(fetchContactsPage).toHaveBeenCalledTimes(1)
  })

  it('loads a failed listing again once its failure is cleared', async () => {
    vi.mocked(fetchContactsPage)
      .mockRejectedValueOnce({ response: { status: 400 }, message: 'Bad' })
      .mockResolvedValueOnce({
        entries: [{ addressBookId: 'book1', contact: alice }],
        next: null
      })
    const store = makeStore({ book1: makeBook('book1', []) })

    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )
    store.dispatch(clearListingFailures())
    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )

    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1'])
    expect(state.listings.book1).toEqual(
      expect.objectContaining({ hasMore: false })
    )
    expect(state.listings.book1.failed).toBeUndefined()
  })
})

describe('createContact', () => {
  beforeEach(() => {
    vi.mocked(saveContact).mockImplementation(savedWith())
  })

  it('creates the card only when none exists and keeps its ETag (#649)', async () => {
    vi.mocked(saveContact).mockImplementation(savedWith('"v1"'))
    const store = makeStore({ book1: makeBook('book1', []) })
    const created = { ...alice, id: 'new' }

    await store.dispatch(
      createContact({ userId: 'u1', addressBookId: 'book1', contact: created })
    )

    expect(saveContact).toHaveBeenCalledWith('u1', 'book1', created, 'create')
    expect(store.getState().contacts.addressBooks.book1.contacts).toEqual([
      { ...created, etag: '"v1"' }
    ])
  })

  it('places the contact at its sorted place among the loaded ones', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice, carl]) },
      {
        [ALL_CONTACTS_LISTING]: makeListing(
          [
            ['book1', alice],
            ['book1', carl]
          ],
          'cursor'
        ),
        book1: makeListing(
          [
            ['book1', alice],
            ['book1', carl]
          ],
          'cursor'
        )
      }
    )

    await store.dispatch(
      createContact({ userId: 'u1', addressBookId: 'book1', contact: bob })
    )

    const state = store.getState().contacts
    expect(getListedIds(state, ALL_CONTACTS_LISTING)).toStrictEqual([
      'c1',
      'c2',
      'c3'
    ])
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1', 'c2', 'c3'])
  })

  it('places the contact in the sort order, one without email last in descending order', async () => {
    const withEmail = (contact: Contact, email: string): Contact => ({
      ...contact,
      emails: [{ type: null, value: email }]
    })
    // the names in the opposite order of the emails
    const first = withEmail(alice, 'b@example.org')
    const second = withEmail(bob, 'a@example.org')
    const store = makeStore(
      { book1: makeBook('book1', [first, second]) },
      {
        book1: makeListing([
          ['book1', first],
          ['book1', second]
        ])
      },
      { by: 'email', order: 'desc' }
    )

    await store.dispatch(
      createContact({
        userId: 'u1',
        addressBookId: 'book1',
        contact: withEmail(dora, 'c@example.org')
      })
    )
    await store.dispatch(
      createContact({ userId: 'u1', addressBookId: 'book1', contact: carl })
    )

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c4',
      'c1',
      'c2',
      'c3'
    ])
  })

  it('leaves a contact sorted after the loaded ones to the next pages', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      { book1: makeListing([['book1', alice]], 'cursor') }
    )

    await store.dispatch(
      createContact({ userId: 'u1', addressBookId: 'book1', contact: carl })
    )

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c1'
    ])
  })

  it('moves the start of the next pages with the contacts placed or removed before them', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice, carl]) },
      {
        book1: makeListing(
          [
            ['book1', alice],
            ['book1', carl]
          ],
          'p3',
          [
            { after: null, refIndex: 0 },
            { after: 'p2', refIndex: 1 }
          ]
        )
      }
    )
    const getPageStarts = (): number[] =>
      store.getState().contacts.listings.book1.pages.map(page => page.refIndex)

    await store.dispatch(
      createContact({ userId: 'u1', addressBookId: 'book1', contact: bob })
    )

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c1',
      'c2',
      'c3'
    ])
    expect(getPageStarts()).toStrictEqual([0, 2])

    vi.mocked(deleteContactDao).mockResolvedValue()
    await store.dispatch(
      deleteContact({ userId: 'u1', addressBookId: 'book1', contactId: 'c1' })
    )

    expect(getPageStarts()).toStrictEqual([0, 1])
  })

  it('appends a contact sorted last to a complete listing', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      { book1: makeListing([['book1', alice]]) }
    )

    await store.dispatch(
      createContact({ userId: 'u1', addressBookId: 'book1', contact: carl })
    )

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c1',
      'c3'
    ])
  })
})

describe('updateContact', () => {
  beforeEach(() => {
    vi.mocked(saveContact).mockImplementation(savedWith())
  })

  it('updates the version read and keeps the ETag of the saved one (#649)', async () => {
    vi.mocked(saveContact).mockImplementation(savedWith('"v2"'))
    const store = makeStore({ book1: makeBook('book1', [alice]) })
    const updated = { ...alice, title: 'CEO', etag: '"v1"' }

    await store.dispatch(
      updateContact({ userId: 'u1', addressBookId: 'book1', contact: updated })
    )

    expect(saveContact).toHaveBeenCalledWith('u1', 'book1', updated, 'update')
    expect(store.getState().contacts.addressBooks.book1.contacts[0]).toEqual({
      ...updated,
      etag: '"v2"'
    })
  })

  it('keeps the card as read back after the save, with its ETag (#649)', async () => {
    const readBack = { ...alice, title: 'CEO', phones: [], etag: '"v3"' }
    vi.mocked(saveContact).mockResolvedValue(readBack)
    const store = makeStore({ book1: makeBook('book1', [alice]) })

    await store.dispatch(
      updateContact({
        userId: 'u1',
        addressBookId: 'book1',
        contact: { ...alice, title: 'CEO', etag: '"v1"' }
      })
    )

    expect(store.getState().contacts.addressBooks.book1.contacts[0]).toEqual(
      readBack
    )
  })

  it('tells the contact changed meanwhile when the server refuses the save (#649)', async () => {
    vi.mocked(saveContact).mockRejectedValue({
      response: { status: 412 },
      message: 'Precondition Failed'
    })
    const store = makeStore({ book1: makeBook('book1', [alice]) })

    await store.dispatch(
      updateContact({
        userId: 'u1',
        addressBookId: 'book1',
        contact: { ...alice, title: 'CEO', etag: '"v1"' }
      })
    )

    const state = store.getState().contacts
    expect(state.error).toBe('contacts.errors.changedMeanwhile')
    expect(state.addressBooks.book1.contacts[0]).toEqual(alice)
  })

  describe('with the edits of the form, when the card changed meanwhile (#649)', () => {
    const opened = { ...alice, etag: '"v1"' }
    const edited = { ...opened, title: 'CEO' }
    const edits = { opened, fields: ['title' as const] }
    const preconditionFailed = {
      response: { status: 412 },
      message: 'Precondition Failed'
    }

    const saveEdits = async (): Promise<ReturnType<typeof makeStore>> => {
      const store = makeStore({ book1: makeBook('book1', [alice]) })
      await store.dispatch(
        updateContact({
          userId: 'u1',
          addressBookId: 'book1',
          contact: edited,
          edits
        })
      )
      return store
    }

    beforeEach(() => {
      vi.mocked(saveContact)
        .mockReset()
        .mockRejectedValueOnce(preconditionFailed)
        .mockImplementation(savedWith('"v3"'))
    })

    it('saves the edits again over that version, against its ETag', async () => {
      const current = { ...opened, note: 'Met at FOSDEM', etag: '"v2"' }
      vi.mocked(fetchSavedContact).mockResolvedValue(current)

      const store = await saveEdits()

      const rebased = { ...current, title: 'CEO' }
      expect(fetchSavedContact).toHaveBeenCalledWith('u1', 'book1', 'c1')
      expect(saveContact).toHaveBeenLastCalledWith(
        'u1',
        'book1',
        rebased,
        'update'
      )
      const state = store.getState().contacts
      expect(state.error).toBeNull()
      expect(state.addressBooks.book1.contacts[0]).toEqual({
        ...rebased,
        etag: '"v3"'
      })
    })

    it('tells the contact changed meanwhile when that version changed an edited field', async () => {
      vi.mocked(fetchSavedContact).mockResolvedValue({
        ...opened,
        title: 'CFO',
        etag: '"v2"'
      })

      const store = await saveEdits()

      expect(saveContact).toHaveBeenCalledTimes(1)
      expect(store.getState().contacts.error).toBe(
        'contacts.errors.changedMeanwhile'
      )
    })

    it('tells the contact changed meanwhile when that version cannot be read', async () => {
      vi.mocked(fetchSavedContact).mockRejectedValue(new Error('Network'))

      const store = await saveEdits()

      expect(saveContact).toHaveBeenCalledTimes(1)
      expect(store.getState().contacts.error).toBe(
        'contacts.errors.changedMeanwhile'
      )
    })

    it('tells the contact changed meanwhile when the second save is refused too', async () => {
      vi.mocked(fetchSavedContact).mockResolvedValue({
        ...opened,
        etag: '"v2"'
      })
      vi.mocked(saveContact).mockReset().mockRejectedValue(preconditionFailed)

      const store = await saveEdits()

      expect(saveContact).toHaveBeenCalledTimes(2)
      expect(store.getState().contacts.error).toBe(
        'contacts.errors.changedMeanwhile'
      )
    })
  })

  it('moves a renamed contact to its new sorted place', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice, bob]) },
      {
        book1: makeListing([
          ['book1', alice],
          ['book1', bob]
        ])
      }
    )

    await store.dispatch(
      updateContact({
        userId: 'u1',
        addressBookId: 'book1',
        contact: { ...alice, displayName: 'Zoe Roche' }
      })
    )

    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c2', 'c1'])
    expect(state.addressBooks.book1.contacts[0].displayName).toBe('Zoe Roche')
  })

  it('keeps the last loaded contact listed, as the next pages start after it', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice, bob]) },
      {
        book1: makeListing(
          [
            ['book1', alice],
            ['book1', bob]
          ],
          'cursor'
        )
      }
    )

    await store.dispatch(
      updateContact({
        userId: 'u1',
        addressBookId: 'book1',
        contact: { ...bob, emails: [{ type: null, value: 'bob@twake.app' }] }
      })
    )

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c1',
      'c2'
    ])
  })
})

describe('deleteContact', () => {
  it('removes the contact from its book and from the listings', async () => {
    vi.mocked(deleteContactDao).mockResolvedValue()
    const store = makeStore(
      { book1: makeBook('book1', [alice, bob]) },
      {
        [ALL_CONTACTS_LISTING]: makeListing(
          [
            ['book1', alice],
            ['book1', bob]
          ],
          'cursor'
        ),
        book1: makeListing([
          ['book1', alice],
          ['book1', bob]
        ])
      }
    )

    await store.dispatch(
      deleteContact({ userId: 'u1', addressBookId: 'book1', contactId: 'c1' })
    )

    const state = store.getState().contacts
    expect(state.addressBooks.book1.contacts).toStrictEqual([bob])
    expect(state.addressBooks.book1.contactsCount).toBe(1)
    expect(getListedIds(state, ALL_CONTACTS_LISTING)).toStrictEqual(['c2'])
    expect(getListedIds(state, 'book1')).toStrictEqual(['c2'])
  })

  it('never takes contactsCount below zero', () => {
    const store = makeStore({ book1: makeBook('book1', [], 0) })
    const args = { userId: 'u1', addressBookId: 'book1', contactId: 'c1' }

    store.dispatch(deleteContact.fulfilled(args, 'r1', args))

    expect(store.getState().contacts.addressBooks.book1.contactsCount).toBe(0)
  })

  it('leaves an unknown contactsCount unknown', () => {
    const store = makeStore({ book1: makeBook('book1', [alice], null) })
    const args = { userId: 'u1', addressBookId: 'book1', contactId: 'c1' }

    store.dispatch(deleteContact.fulfilled(args, 'r1', args))

    expect(
      store.getState().contacts.addressBooks.book1.contactsCount
    ).toBeNull()
  })
})

describe('moveContact', () => {
  beforeEach(() => {
    vi.mocked(moveContactDao).mockResolvedValue()
  })

  it('moves the contact to the target book and its listings', async () => {
    const store = makeStore(
      { book1: makeBook('book1', [alice]), book2: makeBook('book2', [bob]) },
      {
        [ALL_CONTACTS_LISTING]: makeListing([
          ['book1', alice],
          ['book2', bob]
        ]),
        book1: makeListing([['book1', alice]]),
        book2: makeListing([['book2', bob]])
      }
    )

    await store.dispatch(
      moveContact({
        userId: 'u1',
        fromAddressBookId: 'book1',
        toAddressBookId: 'book2',
        contact: alice
      })
    )

    const state = store.getState().contacts
    expect(state.addressBooks.book1.contacts).toHaveLength(0)
    expect(state.addressBooks.book1.contactsCount).toBe(0)
    expect(state.addressBooks.book2.contactsCount).toBe(2)
    expect(getListedIds(state, 'book1')).toStrictEqual([])
    expect(getListedIds(state, 'book2')).toStrictEqual(['c1', 'c2'])
    expect(state.listings[ALL_CONTACTS_LISTING].refs[0]).toStrictEqual({
      addressBookId: 'book2',
      contactId: 'c1'
    })
  })

  it('lists the moved contact once when the destination listed a card with its id', () => {
    const stale = { ...alice, displayName: 'Old Alice' }
    const store = makeStore(
      { book1: makeBook('book1', [alice]), book2: makeBook('book2', [stale]) },
      {
        book2: makeListing([['book2', stale]]),
        [ALL_CONTACTS_LISTING]: makeListing([
          ['book1', alice],
          ['book2', stale]
        ])
      }
    )
    const args = {
      userId: 'u1',
      fromAddressBookId: 'book1',
      toAddressBookId: 'book2',
      contact: alice
    }

    store.dispatch(moveContact.fulfilled(args, 'r1', args))

    const state = store.getState().contacts
    expect(getListedIds(state, 'book2')).toStrictEqual(['c1'])
    expect(state.listings[ALL_CONTACTS_LISTING].refs).toStrictEqual([
      aRef('book2', alice)
    ])
  })

  it('replaces the contact if it already exists in the target book', async () => {
    const store = makeStore({
      book1: makeBook('book1', [alice]),
      book2: makeBook('book2', [{ ...alice, displayName: 'Alice Old' }])
    })

    await store.dispatch(
      moveContact({
        userId: 'u1',
        fromAddressBookId: 'book1',
        toAddressBookId: 'book2',
        contact: { ...alice, displayName: 'Alice Updated' }
      })
    )

    const { addressBooks } = store.getState().contacts
    expect(addressBooks.book1.contacts).toHaveLength(0)
    expect(addressBooks.book2.contacts[0].displayName).toBe('Alice Updated')
    expect(addressBooks.book2.contactsCount).toBe(1)
  })

  it('never takes the source contactsCount below zero', () => {
    const store = makeStore({
      book1: makeBook('book1', [], 0),
      book2: makeBook('book2', [bob])
    })
    const args = {
      userId: 'u1',
      fromAddressBookId: 'book1',
      toAddressBookId: 'book2',
      contact: alice
    }

    store.dispatch(moveContact.fulfilled(args, 'r1', args))

    const { addressBooks } = store.getState().contacts
    expect(addressBooks.book1.contactsCount).toBe(0)
    expect(addressBooks.book2.contactsCount).toBe(2)
  })

  it('does not change contactsCount when it is null', async () => {
    const store = makeStore({
      book1: makeBook('book1', [alice], null),
      book2: makeBook('book2', [], null)
    })

    await store.dispatch(
      moveContact({
        userId: 'u1',
        fromAddressBookId: 'book1',
        toAddressBookId: 'book2',
        contact: alice
      })
    )

    const { addressBooks } = store.getState().contacts
    expect(addressBooks.book1.contactsCount).toBeNull()
    expect(addressBooks.book2.contactsCount).toBeNull()
  })

  it('sets a translation key, not the raw message, when the move fails', async () => {
    vi.mocked(moveContactDao).mockRejectedValue(new Error('Move failed'))
    const store = makeStore({
      book1: makeBook('book1', [alice]),
      book2: makeBook('book2', [])
    })

    await store.dispatch(
      moveContact({
        userId: 'u1',
        fromAddressBookId: 'book1',
        toAddressBookId: 'book2',
        contact: alice
      })
    )

    expect(store.getState().contacts.error).toBe('contacts.moveContact.error')
  })
})

describe('fetchUpdatedContacts', () => {
  it('reloads the last two pages of the listings showing the book', async () => {
    vi.mocked(fetchContactsPage)
      .mockResolvedValueOnce({
        entries: [
          { addressBookId: 'book1', contact: { ...bob, displayName: 'Bo' } },
          { addressBookId: 'book1', contact: dora }
        ],
        next: 'n3'
      })
      .mockResolvedValueOnce({
        entries: [{ addressBookId: 'book1', contact: carl }],
        next: 'n4'
      })
    const store = makeStore(
      { book1: makeBook('book1', [alice, bob, carl]) },
      {
        book1: makeListing(
          [
            ['book1', alice],
            ['book1', bob],
            ['book1', carl]
          ],
          'p4',
          [
            { after: null, refIndex: 0 },
            { after: 'p2', refIndex: 1 },
            { after: 'p3', refIndex: 2 }
          ]
        )
      }
    )

    await store.dispatch(
      fetchUpdatedContacts({ userId: 'u1', bookId: 'book1', newSyncToken: 7 })
    )

    expect(fetchContactsPage).toHaveBeenNthCalledWith(
      1,
      'u1',
      expect.objectContaining({ id: 'book1' }),
      { after: 'p2', sort: DEFAULT_CONTACT_SORT },
      false
    )
    expect(fetchContactsPage).toHaveBeenNthCalledWith(
      2,
      'u1',
      expect.objectContaining({ id: 'book1' }),
      { after: 'n3', sort: DEFAULT_CONTACT_SORT },
      false
    )
    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1', 'c2', 'c4', 'c3'])
    expect(state.listings.book1.pages).toStrictEqual([
      { after: null, refIndex: 0 },
      { after: 'p2', refIndex: 1 },
      { after: 'n3', refIndex: 3 }
    ])
    expect(state.listings.book1.next).toBe('n4')
    expect(state.addressBooks.book1.contacts[1].displayName).toBe('Bo')
    expect(state.addressBooks.book1.syncToken).toBe(7)
  })

  it('reloads the listing of every book too', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [{ addressBookId: 'book1', contact: bob }],
      next: null
    })
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      { [ALL_CONTACTS_LISTING]: makeListing([['book1', alice]]) }
    )

    await store.dispatch(
      fetchUpdatedContacts({ userId: 'u1', bookId: 'book1', newSyncToken: 7 })
    )

    expect(fetchContactsPage).toHaveBeenLastCalledWith(
      'u1',
      null,
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )
    expect(
      getListedIds(store.getState().contacts, ALL_CONTACTS_LISTING)
    ).toStrictEqual(['c2'])
  })

  it('loads the first page of the listing of an empty book', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [{ addressBookId: 'book1', contact: alice }],
      next: null
    })
    const store = makeStore(
      { book1: makeBook('book1', []) },
      { book1: makeListing([], null, []) }
    )

    await store.dispatch(
      fetchUpdatedContacts({ userId: 'u1', bookId: 'book1', newSyncToken: 7 })
    )

    expect(fetchContactsPage).toHaveBeenLastCalledWith(
      'u1',
      expect.objectContaining({ id: 'book1' }),
      { after: null, sort: DEFAULT_CONTACT_SORT },
      false
    )
    const state = store.getState().contacts
    expect(getListedIds(state, 'book1')).toStrictEqual(['c1'])
    expect(state.listings.book1.pages).toStrictEqual([
      { after: null, refIndex: 0 }
    ])
    expect(state.addressBooks.book1.syncToken).toBe(7)
  })

  it('drops a reload read in the order the listings left meanwhile', async () => {
    let resolveReload: (page: {
      entries: ContactEntry[]
      next: string | null
    }) => void = () => undefined
    vi.mocked(fetchContactsPage)
      .mockReturnValueOnce(new Promise(resolve => (resolveReload = resolve)))
      .mockResolvedValueOnce({
        entries: [{ addressBookId: 'book1', contact: bob }],
        next: null
      })
    const store = makeStore(
      { book1: makeBook('book1', [alice, bob]) },
      { book1: makeListing([['book1', alice]]) }
    )

    const reload = store.dispatch(
      fetchUpdatedContacts({ userId: 'u1', bookId: 'book1', newSyncToken: 7 })
    )
    store.dispatch(setContactSort({ by: 'email', order: 'asc' }))
    await store.dispatch(
      fetchMoreContacts({ userId: 'u1', listingKey: 'book1' })
    )
    resolveReload({
      entries: [{ addressBookId: 'book1', contact: alice }],
      next: null
    })
    await reload

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c2'
    ])
  })

  it('skips a change already loaded', async () => {
    vi.mocked(fetchContactsPage).mockClear()
    const store = makeStore(
      { book1: { ...makeBook('book1', [alice]), syncToken: 7 } },
      { book1: makeListing([['book1', alice]]) }
    )

    await store.dispatch(
      fetchUpdatedContacts({ userId: 'u1', bookId: 'book1', newSyncToken: 7 })
    )

    expect(fetchContactsPage).not.toHaveBeenCalled()
  })

  it('leaves a listing loading another page meanwhile, for the same push to reload it', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [{ addressBookId: 'book1', contact: bob }],
      next: null
    })
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      {
        book1: {
          ...makeListing([['book1', alice]], 'p2'),
          loadingRequestId: 'page-in-flight'
        }
      }
    )

    await store.dispatch(
      fetchUpdatedContacts({ userId: 'u1', bookId: 'book1', newSyncToken: 7 })
    )

    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c1'
    ])
    expect(store.getState().contacts.addressBooks.book1.syncToken).toBe(
      undefined
    )
  })
})

describe('subscribeAddressBook', () => {
  it('adds the book and restarts My contacts to list its contacts', async () => {
    const subscribed = makeBook('subscribed', [], null)
    vi.mocked(subscribeToAddressBook).mockResolvedValue(subscribed)
    const store = makeStore(
      { book1: makeBook('book1', [alice]) },
      {
        [ALL_CONTACTS_LISTING]: makeListing([['book1', alice]]),
        book1: makeListing([['book1', alice]])
      }
    )

    await store.dispatch(
      subscribeAddressBook({ userId: 'u1', source: makeBook('source', []) })
    )

    const { addressBooks, listings } = store.getState().contacts
    expect(addressBooks.subscribed).toStrictEqual({ ...subscribed })
    expect(listings[ALL_CONTACTS_LISTING]).toBe(undefined)
    expect(getListedIds(store.getState().contacts, 'book1')).toStrictEqual([
      'c1'
    ])
  })
})
