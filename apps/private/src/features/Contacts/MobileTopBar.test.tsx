import {
  aDomainBook,
  anAddressBook,
  byId,
  theDefaultBook
} from '@common/test/builders'
import { DEFAULT_CONTACT_SORT } from '@common/features/Contacts/constants'
import { fireEvent, render, RenderResult, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import I18n from 'twake-i18n'
import { setupStore } from '@common/app/store'
import { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { MobileTopBar, MobileTopBarProps } from './MobileTopBar'

vi.mock('@common/config', async () => {
  const actual =
    await vi.importActual<typeof import('@common/config')>('@common/config')
  return {
    ...actual,
    config: { ...actual.config, THEME_PICKER: true }
  }
})

vi.mock('@linagora/twake-mui', async () => {
  const actual = await vi.importActual<typeof import('@linagora/twake-mui')>(
    '@linagora/twake-mui'
  )
  return {
    ...actual,
    useBreakpoints: () => ({
      isMobile: true,
      isTablet: false,
      isDesktop: false,
      isExtraLarge: false
    })
  }
})

const defaultPreloadedState = {
  user: {
    userData: { openpaasId: 'u1' },
    coreConfig: { language: null, datetime: { timeZone: null } }
  } as UserState,
  contacts: {
    addressBooks: byId(theDefaultBook({ name: 'My contacts' })),
    listings: {},
    sort: DEFAULT_CONTACT_SORT,
    loading: false,
    error: null
  }
}

const renderMobileTopBar = (
  props: Partial<MobileTopBarProps> = {},
  preloadedState = defaultPreloadedState
): RenderResult & { props: MobileTopBarProps } => {
  const store = setupStore(preloadedState)
  const defaultProps: MobileTopBarProps = {
    onOpenSidebar: vi.fn(),
    onToggleSearch: vi.fn(),
    isAddressBookPage: true,
    title: 'My contacts',
    addressBookId: 'contacts',
    ...props
  }

  return {
    ...render(
      <Provider store={store}>
        <TwakeMuiThemeProvider>
          <I18n dictRequire={() => en} lang="en">
            <MemoryRouter>
              <MobileTopBar {...defaultProps} />
            </MemoryRouter>
          </I18n>
        </TwakeMuiThemeProvider>
      </Provider>
    ),
    props: defaultProps
  }
}

describe('MobileTopBar', () => {
  it.each([true, false])(
    'renders the theme picker (address book page: %s)',
    isAddressBookPage => {
      renderMobileTopBar({ isAddressBookPage })

      expect(
        screen.getByRole('button', { name: en.theme.title })
      ).toBeInTheDocument()
    }
  )

  it('renders menu icon button and calls onOpenSidebar when clicked', () => {
    const onOpenSidebar = vi.fn()
    renderMobileTopBar({ onOpenSidebar })

    const menuButton = screen.getByRole('button', {
      name: en.contacts.nav.menu
    })
    expect(menuButton).toBeInTheDocument()

    fireEvent.click(menuButton)
    expect(onOpenSidebar).toHaveBeenCalledTimes(1)
  })

  it('renders title and hides import button for an empty address book', () => {
    renderMobileTopBar({
      isAddressBookPage: true,
      title: 'Custom Address Book'
    })

    expect(
      screen.getByRole('heading', { name: 'Custom Address Book' })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: en.contacts.empty.import })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: en.contacts.nav.search })
    ).not.toBeInTheDocument()
  })

  it('keeps a long title on one line, cut with an ellipsis and readable in full on hover', () => {
    const longTitle = 'International Partners Directory 2027'
    renderMobileTopBar({ isAddressBookPage: true, title: longTitle })

    const heading = screen.getByRole('heading', { name: longTitle })
    expect(heading).toHaveStyle({
      whiteSpace: 'nowrap',
      overflow: 'hidden',
      textOverflow: 'ellipsis'
    })
    expect(heading).toHaveAttribute('title', longTitle)
  })

  it('renders search button and hides title/import button when not on address book page', () => {
    const onToggleSearch = vi.fn()
    renderMobileTopBar({
      isAddressBookPage: false,
      title: 'Should not display',
      onToggleSearch
    })

    expect(
      screen.queryByRole('heading', { name: 'Should not display' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: en.contacts.empty.import })
    ).not.toBeInTheDocument()

    const searchButton = screen.getByRole('button', {
      name: en.contacts.nav.search
    })
    expect(searchButton).toBeInTheDocument()

    fireEvent.click(searchButton)
    expect(onToggleSearch).toHaveBeenCalledTimes(1)
  })

  it('offers export and delete for a personal address book', () => {
    const book = anAddressBook()
    renderMobileTopBar(
      { addressBookId: book.id },
      {
        ...defaultPreloadedState,
        contacts: {
          ...defaultPreloadedState.contacts,
          addressBooks: byId(book)
        }
      }
    )

    fireEvent.click(screen.getByRole('button', { name: en.contacts.menu.more }))
    expect(
      screen.getByRole('menuitem', { name: en.contacts.menu.export })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('menuitem', { name: en.contacts.menu.delete })
    ).toBeInTheDocument()
  })

  it('offers only export for the domain address book', () => {
    const domainBook = aDomainBook()
    renderMobileTopBar(
      {
        isAddressBookPage: true,
        title: en.contacts.domainAddressBook,
        addressBookId: domainBook.id
      },
      {
        ...defaultPreloadedState,
        contacts: {
          ...defaultPreloadedState.contacts,
          addressBooks: byId(domainBook)
        }
      }
    )

    expect(
      screen.getByRole('heading', { name: en.contacts.domainAddressBook })
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: en.contacts.menu.more }))
    expect(
      screen.getByRole('menuitem', { name: en.contacts.menu.export })
    ).toBeInTheDocument()
    expect(screen.getAllByRole('menuitem')).toHaveLength(1)
  })
})
