import { classifyAddressBooks } from '@common/features/Contacts/addressBookModel'
import { DEFAULT_CONTACT_SORT } from '@common/features/Contacts/constants'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within
} from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import I18n from 'twake-i18n'
import { setupStore } from '@common/app/store'
import { deleteContact } from '@common/features/Contacts/ContactsDao'
import { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { ContactActionsMenu } from './ContactActionsMenu'

const mockUseBreakpoints = vi.hoisted(() =>
  vi.fn(() => ({
    isMobile: false,
    isTablet: false,
    isDesktop: true,
    isExtraLarge: false
  }))
)

vi.mock('@linagora/twake-mui', async () => {
  const actual = await vi.importActual<typeof import('@linagora/twake-mui')>(
    '@linagora/twake-mui'
  )
  return {
    ...actual,
    useBreakpoints: () => mockUseBreakpoints()
  }
})

vi.mock('@common/features/Contacts/ContactsDao')

describe('ContactActionsMenu', () => {
  beforeEach(() => {
    mockUseBreakpoints.mockReturnValue({
      isMobile: false,
      isTablet: false,
      isDesktop: true,
      isExtraLarge: false
    })
  })
  it('deletes the contact after confirmation', async () => {
    const store = setupStore({
      user: { userData: { openpaasId: 'u1' } } as UserState,
      contacts: {
        addressBooks: classifyAddressBooks({
          book1: {
            id: 'book1',
            userId: 'u1',
            name: 'Book 1',
            contactsCount: 1,
            acl: [],
            canWrite: true,
            contacts: [{ id: 'c1', displayName: 'Alice Roche', emails: [] }]
          }
        }),
        listings: {},
        sort: DEFAULT_CONTACT_SORT,
        loading: false,
        error: null
      }
    })
    const onDeleted = vi.fn()
    render(
      <Provider store={store}>
        <TwakeMuiThemeProvider>
          <I18n dictRequire={() => en} lang="en">
            <MemoryRouter>
              <ContactActionsMenu
                contact={{ id: 'c1', displayName: 'Alice Roche', emails: [] }}
                addressBookId="book1"
                onDeleted={onDeleted}
              />
            </MemoryRouter>
          </I18n>
        </TwakeMuiThemeProvider>
      </Provider>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(screen.getByText('Delete this contact?')).toBeInTheDocument()
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' })
    )

    await waitFor(() => expect(onDeleted).toHaveBeenCalled())
    expect(deleteContact).toHaveBeenCalledWith('u1', 'book1', 'c1')
    expect(store.getState().contacts.addressBooks.book1.contacts).toEqual([])
  })

  it('renders a Button with text label on desktop', () => {
    const store = setupStore({
      user: { userData: { openpaasId: 'u1' } } as UserState,
      contacts: {
        addressBooks: classifyAddressBooks({
          book1: {
            id: 'book1',
            userId: 'u1',
            name: 'Book 1',
            contactsCount: 1,
            acl: [],
            canWrite: true,
            contacts: [{ id: 'c1', displayName: 'Alice Roche', emails: [] }]
          }
        }),
        listings: {},
        sort: DEFAULT_CONTACT_SORT,
        loading: false,
        error: null
      }
    })

    render(
      <Provider store={store}>
        <TwakeMuiThemeProvider>
          <I18n dictRequire={() => en} lang="en">
            <MemoryRouter>
              <ContactActionsMenu
                contact={{ id: 'c1', displayName: 'Alice Roche', emails: [] }}
                addressBookId="book1"
              />
            </MemoryRouter>
          </I18n>
        </TwakeMuiThemeProvider>
      </Provider>
    )

    const editButton = screen.getByRole('button', { name: 'Edit' })
    expect(editButton).toHaveTextContent('Edit')
  })

  it('renders an IconButton with Pen icon and tooltip on mobile', () => {
    mockUseBreakpoints.mockReturnValue({
      isMobile: true,
      isTablet: false,
      isDesktop: false,
      isExtraLarge: false
    })

    const store = setupStore({
      user: { userData: { openpaasId: 'u1' } } as UserState,
      contacts: {
        addressBooks: classifyAddressBooks({
          book1: {
            id: 'book1',
            userId: 'u1',
            name: 'Book 1',
            contactsCount: 1,
            acl: [],
            canWrite: true,
            contacts: [{ id: 'c1', displayName: 'Alice Roche', emails: [] }]
          }
        }),
        listings: {},
        sort: DEFAULT_CONTACT_SORT,
        loading: false,
        error: null
      }
    })

    render(
      <Provider store={store}>
        <TwakeMuiThemeProvider>
          <I18n dictRequire={() => en} lang="en">
            <MemoryRouter>
              <ContactActionsMenu
                contact={{ id: 'c1', displayName: 'Alice Roche', emails: [] }}
                addressBookId="book1"
              />
            </MemoryRouter>
          </I18n>
        </TwakeMuiThemeProvider>
      </Provider>
    )

    const editButton = screen.getByRole('button', { name: 'Edit' })
    expect(editButton).toBeInTheDocument()
    expect(editButton).not.toHaveTextContent('Edit')
  })

  it('opens the more actions menu, also for a read-only book', () => {
    const store = setupStore({
      user: { userData: { openpaasId: 'u1' } } as UserState,
      contacts: {
        addressBooks: classifyAddressBooks({
          book1: {
            id: 'book1',
            userId: 'u2',
            name: 'Book 1',
            contactsCount: 1,
            acl: [],
            canWrite: false,
            contacts: [{ id: 'c1', displayName: 'Alice Roche', emails: [] }]
          }
        }),
        listings: {},
        sort: DEFAULT_CONTACT_SORT,
        loading: false,
        error: null
      }
    })

    render(
      <Provider store={store}>
        <TwakeMuiThemeProvider>
          <I18n dictRequire={() => en} lang="en">
            <MemoryRouter>
              <ContactActionsMenu
                contact={{ id: 'c1', displayName: 'Alice Roche', emails: [] }}
                addressBookId="book1"
              />
            </MemoryRouter>
          </I18n>
        </TwakeMuiThemeProvider>
      </Provider>
    )

    expect(screen.queryByRole('button', { name: 'Edit' })).toBe(null)
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    expect(
      screen.getByRole('menuitem', { name: 'Send email' })
    ).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Delete' })).toBe(null)
  })
})
