import { classifyAddressBooks } from '@common/features/Contacts/addressBookModel'
import { setupStore } from '@common/app/store'
import {
  DEFAULT_ADDRESS_BOOK_ID,
  DEFAULT_CONTACT_SORT
} from '@common/features/Contacts/constants'
import { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import fr from '@common/locales/fr.json'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { Link, MemoryRouter, Route, Routes } from 'react-router'
import I18n from 'twake-i18n'
import { ContactsPage } from './ContactsPage'
import {
  deleteAddressBook,
  updateAddressBook
} from '@common/features/Contacts/ContactsSlice'
import { AddressBookWithContacts } from '@common/features/Contacts/contactsTypes'

import * as ContactsDao from '@common/features/Contacts/ContactsDao'

vi.mock('@common/features/Contacts/ContactsDao')
vi.mock('@common/config', async () => {
  const actual =
    await vi.importActual<typeof import('@common/config')>('@common/config')
  return {
    ...actual,
    config: { ...actual.config, THEME_PICKER: true }
  }
})

const mockDeleteAddressBook = vi.mocked(ContactsDao.deleteAddressBook)
const mockUpdateAddressBook = vi.mocked(ContactsDao.updateAddressBook)

const failUpdate = (store: ReturnType<typeof setupStore>): void => {
  act(() => {
    store.dispatch({
      type: 'contacts/updateContact/rejected',
      payload: { status: 403 },
      error: {}
    })
  })
}

function renderPage(
  locale: { lang: string; dict: typeof en } = { lang: 'en', dict: en },
  book1Overrides: Partial<AddressBookWithContacts> = {},
  openpaasId?: string,
  addressBooksFailed = false
): ReturnType<typeof setupStore> {
  const store = setupStore({
    user: {
      userData: { openpaasId },
      coreConfig: { language: null, datetime: { timeZone: null } }
    } as UserState,
    contacts: {
      addressBooks: classifyAddressBooks({
        [DEFAULT_ADDRESS_BOOK_ID]: {
          id: DEFAULT_ADDRESS_BOOK_ID,
          userId: 'u1',
          name: 'My contacts',
          contactsCount: 0,
          acl: [],
          canWrite: true,
          contacts: []
        },
        book1: {
          id: 'book1',
          userId: 'u1',
          name: 'Book 1',
          contactsCount: 0,
          acl: [],
          canWrite: true,
          contacts: [],
          ...book1Overrides
        }
      }),
      listings: {},
      sort: DEFAULT_CONTACT_SORT,
      loading: false,
      error: null,
      addressBooksFailed
    }
  })

  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => locale.dict} lang={locale.lang}>
          <MemoryRouter initialEntries={['/contacts']}>
            <Routes>
              <Route path="/contacts" element={<ContactsPage />}>
                <Route
                  index
                  element={
                    <>
                      <Link to="/contacts/book1">Open address book</Link>
                      <Link to="/contacts?scope=shared">Shared tab</Link>
                    </>
                  }
                />
                <Route
                  path=":addressBookId"
                  element={<div>Address book page</div>}
                />
              </Route>
            </Routes>
          </MemoryRouter>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
  return store
}

describe('ContactsPage theme picker', () => {
  it('is rendered next to the search bar', () => {
    renderPage()

    expect(
      screen.getByRole('button', { name: en.theme.title })
    ).toBeInTheDocument()
  })
})

describe('ContactsPage error banner', () => {
  it('clears the error when navigating to another page', () => {
    const store = renderPage()
    failUpdate(store)
    expect(screen.getByRole('alert')).toHaveTextContent(
      en.contacts.errors.forbidden
    )

    fireEvent.click(screen.getByRole('link', { name: 'Open address book' }))

    expect(screen.getByText('Address book page')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(store.getState().contacts.error).toBeNull()
  })

  it('clears the error when the banner is closed', () => {
    const store = renderPage()
    failUpdate(store)

    fireEvent.click(screen.getByRole('button', { name: /close/i }))

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(store.getState().contacts.error).toBeNull()
  })

  it('labels the banner close button in the user language', () => {
    const store = renderPage({ lang: 'fr', dict: fr })
    failUpdate(store)

    expect(
      screen.getByRole('button', { name: fr.contacts.form.close })
    ).toBeInTheDocument()
  })
})

describe('ContactsPage address book success toast', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('confirms an address book rename once it succeeded', async () => {
    mockUpdateAddressBook.mockResolvedValue(undefined)
    const store = renderPage()

    await act(async () => {
      await store.dispatch(
        updateAddressBook({
          userId: 'u1',
          addressBookId: 'book1',
          name: 'Renamed'
        })
      )
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      en.contacts.addressBook.updateSuccess
    )
  })

  it('confirms the deletion of an own address book', async () => {
    mockDeleteAddressBook.mockResolvedValue(undefined)
    const store = renderPage()

    await act(async () => {
      await store.dispatch(
        deleteAddressBook({ userId: 'u1', addressBookId: 'book1' })
      )
    })

    expect(mockDeleteAddressBook).toHaveBeenCalledWith('u1', 'book1')
    expect(screen.getByRole('alert')).toHaveTextContent(
      en.contacts.addressBook.deleteSuccess
    )
  })

  it('confirms the removal of a shared address book from the list', async () => {
    mockDeleteAddressBook.mockResolvedValue(undefined)
    const store = renderPage({ lang: 'fr', dict: fr }, { ownerId: 'u2' })

    await act(async () => {
      await store.dispatch(
        deleteAddressBook({ userId: 'u1', addressBookId: 'book1' })
      )
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      fr.contacts.addressBook.removeSuccess
    )
  })

  it('shows no success toast when the action failed', async () => {
    mockDeleteAddressBook.mockRejectedValue(new Error('boom'))
    const store = renderPage()

    await act(async () => {
      await store.dispatch(
        deleteAddressBook({ userId: 'u1', addressBookId: 'book1' })
      )
    })

    expect(store.getState().contacts.addressBookSuccess).toBeUndefined()
    expect(
      screen.queryByText(en.contacts.addressBook.deleteSuccess)
    ).not.toBeInTheDocument()
  })

  it('reports a failed deletion of an own address book', async () => {
    mockDeleteAddressBook.mockRejectedValue(new Error('boom'))
    const store = renderPage()

    await act(async () => {
      await store.dispatch(
        deleteAddressBook({ userId: 'u1', addressBookId: 'book1' })
      )
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      en.contacts.errors.deleteAddressBook
    )
  })

  it('reports a failed removal of a shared address book from the list', async () => {
    mockDeleteAddressBook.mockRejectedValue(new Error('boom'))
    const store = renderPage({ lang: 'fr', dict: fr }, { ownerId: 'u2' })

    await act(async () => {
      await store.dispatch(
        deleteAddressBook({ userId: 'u1', addressBookId: 'book1' })
      )
    })

    expect(screen.getByRole('alert')).toHaveTextContent(
      fr.contacts.errors.removeAddressBook
    )
  })

  it('clears the toast when it is closed', async () => {
    mockUpdateAddressBook.mockResolvedValue(undefined)
    const store = renderPage()

    await act(async () => {
      await store.dispatch(
        updateAddressBook({
          userId: 'u1',
          addressBookId: 'book1',
          name: 'Renamed'
        })
      )
    })
    fireEvent.click(screen.getByRole('button', { name: /close/i }))

    expect(store.getState().contacts.addressBookSuccess).toBeNull()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('ContactsPage landmarks', () => {
  it('has a single main landmark and a search landmark', () => {
    renderPage()

    expect(screen.getAllByRole('main')).toHaveLength(1)
    expect(screen.getByRole('search')).toContainElement(
      screen.getByPlaceholderText(en.contacts.search.placeholder)
    )
  })
})

describe('ContactsPage skip link', () => {
  it('is the first link of the page, translated', () => {
    renderPage({ lang: 'fr', dict: fr })

    const [firstLink] = screen.getAllByRole('link')
    expect(firstLink).toHaveTextContent(fr.contacts.nav.skipToContent)
    expect(firstLink).toHaveAttribute('href', '#main-content')
  })

  it('stays visually hidden until it gets the focus', () => {
    renderPage()
    const skipLink = screen.getByRole('link', {
      name: en.contacts.nav.skipToContent
    })
    expect(skipLink).toHaveClass('u-visuallyhidden')

    act(() => skipLink.focus())
    expect(skipLink).not.toHaveClass('u-visuallyhidden')

    act(() => skipLink.blur())
    expect(skipLink).toHaveClass('u-visuallyhidden')
  })

  it('moves the focus to the main area', () => {
    renderPage()

    fireEvent.click(
      screen.getByRole('link', { name: en.contacts.nav.skipToContent })
    )

    expect(screen.getByRole('main')).toHaveFocus()
  })
})

describe('ContactsPage address books failure', () => {
  const failure = { response: { status: 500 }, message: 'Server error' }

  it('loads the books again on the next page visited', async () => {
    const mockFetchAddressBooks = vi.mocked(ContactsDao.fetchAddressBooks)
    mockFetchAddressBooks.mockRejectedValueOnce(failure).mockResolvedValue([])
    const store = renderPage(undefined, {}, 'u1')

    await act(async () => {
      await Promise.resolve()
    })
    expect(store.getState().contacts.addressBooksFailed).toBe(true)
    expect(mockFetchAddressBooks).toHaveBeenCalledTimes(1)

    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Open address book' }))
      await Promise.resolve()
    })

    expect(mockFetchAddressBooks).toHaveBeenCalledTimes(2)
    expect(store.getState().contacts.addressBooksFailed).toBe(false)
  })

  it('loads the books again on a tab switch, the path unchanged', async () => {
    const mockFetchAddressBooks = vi.mocked(ContactsDao.fetchAddressBooks)
    mockFetchAddressBooks.mockRejectedValueOnce(failure).mockResolvedValue([])
    const store = renderPage(undefined, {}, 'u1')

    await act(async () => {
      await Promise.resolve()
    })
    expect(store.getState().contacts.addressBooksFailed).toBe(true)

    await act(async () => {
      fireEvent.click(screen.getByRole('link', { name: 'Shared tab' }))
      await Promise.resolve()
    })

    expect(mockFetchAddressBooks).toHaveBeenCalledTimes(2)
    expect(store.getState().contacts.addressBooksFailed).toBe(false)
  })

  it('loads the books once when mounted after a failure', async () => {
    const mockFetchAddressBooks = vi.mocked(ContactsDao.fetchAddressBooks)
    mockFetchAddressBooks.mockResolvedValue([])
    const store = renderPage(undefined, {}, 'u1', true)

    await act(async () => {
      await Promise.resolve()
    })

    expect(mockFetchAddressBooks).toHaveBeenCalledTimes(1)
    expect(store.getState().contacts.addressBooksFailed).toBe(false)
  })

  it('does not load the books again on navigation once they are loaded', async () => {
    const mockFetchAddressBooks = vi.mocked(ContactsDao.fetchAddressBooks)
    mockFetchAddressBooks.mockResolvedValue([])
    renderPage(undefined, {}, 'u1')

    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.click(screen.getByRole('link', { name: 'Open address book' }))

    expect(mockFetchAddressBooks).toHaveBeenCalledTimes(1)
  })
})
