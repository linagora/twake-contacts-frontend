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
import { Contact } from '@common/features/Contacts/contactsTypes'
import { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { openChat } from '@common/utils/chatSpaUrl'
import { openMailComposer } from '@common/utils/mailSpaUrl'
import {
  deleteContact,
  exportContact
} from '@common/features/Contacts/ContactsDao'
import { downloadFile } from '@common/utils/downloadFile'
import { ContactRowActions } from './ContactRowActions'

const createCalendarEvent = vi.hoisted(() => vi.fn())
vi.mock('./CalendarEventIntent', () => ({
  useCreateCalendarEvent: () => createCalendarEvent
}))
vi.mock('@common/utils/chatSpaUrl')
vi.mock('@common/utils/mailSpaUrl')
vi.mock('@common/features/Contacts/ContactsDao', async () => ({
  ...(await vi.importActual<
    typeof import('@common/features/Contacts/ContactsDao')
  >('@common/features/Contacts/ContactsDao')),
  exportContact: vi.fn(),
  deleteContact: vi.fn()
}))
vi.mock('@common/utils/downloadFile', async () => ({
  ...(await vi.importActual<typeof import('@common/utils/downloadFile')>(
    '@common/utils/downloadFile'
  )),
  downloadFile: vi.fn()
}))

const contact: Contact = {
  id: 'c1',
  displayName: 'Jane Doe',
  emails: [{ type: 'work', value: 'jane.doe@example.com' }],
  socialProfiles: [{ type: 'matrix', value: 'jane' }]
}

const renderRowActions = (canWrite = true): ReturnType<typeof setupStore> => {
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
          canWrite,
          contacts: [contact]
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
            <ContactRowActions contact={contact} addressBookId="book1" />
          </MemoryRouter>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
  return store
}

describe('ContactRowActions', () => {
  it.each([
    ['Send email', openMailComposer],
    ['Create event', createCalendarEvent],
    ['Open chat', openChat]
  ])('closes the menu after choosing "%s"', async (label, action) => {
    renderRowActions()

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(screen.getByRole('menuitem', { name: label }))

    expect(action).toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    )
  })
})

describe('ContactRowActions tooltip', () => {
  const showMoreActionsTooltip = async (): Promise<HTMLElement> => {
    fireEvent.mouseOver(screen.getByRole('button', { name: 'More actions' }))
    return screen.findByRole('tooltip', { name: en.contacts.menu.more })
  }

  it('stays open while the pointer moves onto it', async () => {
    renderRowActions()
    const tooltip = await showMoreActionsTooltip()

    fireEvent.mouseLeave(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.mouseOver(tooltip)
    await new Promise(resolve => setTimeout(resolve, 300))

    expect(
      screen.getByRole('tooltip', { name: en.contacts.menu.more })
    ).toBeInTheDocument()
  })

  it('closes when the pointer leaves both the button and the tooltip', async () => {
    renderRowActions()
    const tooltip = await showMoreActionsTooltip()

    fireEvent.mouseLeave(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.mouseOver(tooltip)
    fireEvent.mouseLeave(tooltip)

    await waitFor(() =>
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    )
  })

  it('sits left of the Edit button, not over it', async () => {
    renderRowActions()
    const moreButton = screen.getByRole('button', { name: 'More actions' })
    // revealed on row hover only, hence out of the accessibility tree
    const editButton = screen.getByLabelText(en.contacts.menu.edit)
    const editLeft = 600
    const rects = new Map<Element | null, DOMRect>([
      [moreButton.parentElement, new DOMRect(editLeft, 260, 88, 40)],
      [editButton, new DOMRect(editLeft, 260, 40, 40)],
      [moreButton, new DOMRect(editLeft + 48, 260, 40, 40)]
    ])
    const tooltipWidth = 100
    const isPopper = (element: Element): boolean =>
      element.classList.contains('MuiTooltip-popper')
    const getRect = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        return isPopper(this)
          ? new DOMRect(0, 0, tooltipWidth, 32)
          : (rects.get(this) ?? new DOMRect(0, 0, 0, 0))
      })
    // Popper sizes the tooltip with offsetWidth, always 0 in jsdom
    const offsetWidth = vi
      .spyOn(HTMLElement.prototype, 'offsetWidth', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return isPopper(this) ? tooltipWidth : 0
      })

    const tooltip = await showMoreActionsTooltip()
    const popper = tooltip.closest<HTMLElement>('.MuiTooltip-popper')
    // Popper translates the tooltip from the left edge of the page, or from
    // its right edge when it sets `right`, as it does for a left placement
    const popperRight = (): number => {
      const translateX = Number(
        /^translate\((-?\d+)px/.exec(popper?.style.transform ?? '')?.[1]
      )
      return popper?.style.right
        ? document.documentElement.clientWidth + translateX
        : translateX + tooltipWidth
    }

    await waitFor(() => expect(popperRight()).toBeLessThanOrEqual(editLeft))
    getRect.mockRestore()
    offsetWidth.mockRestore()
  })

  it('closes on Escape', async () => {
    renderRowActions()
    await showMoreActionsTooltip()

    fireEvent.keyDown(document, { key: 'Escape' })

    await waitFor(() =>
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
    )
  })
})

describe('ContactRowActions export', () => {
  const vcf = new Blob(['BEGIN:VCARD'], { type: 'text/vcard' })

  it('downloads the contact as a vCard named after it', async () => {
    vi.mocked(exportContact).mockResolvedValue(vcf)
    renderRowActions()

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(
      screen.getByRole('menuitem', { name: en.contacts.menu.export })
    )

    expect(exportContact).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'book1', userId: 'u1' }),
      'c1'
    )
    await waitFor(() =>
      expect(downloadFile).toHaveBeenCalledWith(vcf, 'Jane Doe.vcf')
    )
  })

  it('offers export on a read-only address book', () => {
    renderRowActions(false)

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))

    expect(
      screen.getByRole('menuitem', { name: en.contacts.menu.export })
    ).toBeInTheDocument()
  })

  it('reports a failed export', async () => {
    vi.mocked(exportContact).mockRejectedValue(new Error('500'))
    renderRowActions()

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(
      screen.getByRole('menuitem', { name: en.contacts.menu.export })
    )

    expect(
      await screen.findByText(en.contacts.errors.exportContact)
    ).toBeInTheDocument()
    expect(downloadFile).not.toHaveBeenCalled()
  })
})

describe('ContactRowActions delete', () => {
  const rawMessage = 'Request failed with status code 500 Internal Server Error'

  const confirmDelete = (): void => {
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(
      screen.getByRole('menuitem', { name: en.contacts.menu.delete })
    )
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: en.contacts.delete.confirm
      })
    )
  }

  it('reports a failed deletion once, through the translated slice error', async () => {
    vi.mocked(deleteContact).mockRejectedValue(
      Object.assign(new Error(rawMessage), {
        name: 'HTTPError',
        response: { status: 500 }
      })
    )
    const store = renderRowActions()

    confirmDelete()

    await waitFor(() =>
      expect(store.getState().contacts.error).toBe('contacts.errors.delete')
    )
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(rawMessage)).not.toBeInTheDocument()
    expect(store.getState().contacts.addressBooks.book1.contacts).toEqual([
      contact
    ])
  })

  it('closes the dialog once the contact is deleted', async () => {
    vi.mocked(deleteContact).mockResolvedValue(undefined)
    const store = renderRowActions()

    confirmDelete()

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(deleteContact).toHaveBeenCalledWith('u1', 'book1', 'c1')
    expect(store.getState().contacts.addressBooks.book1.contacts).toEqual([])
    expect(store.getState().contacts.error).toBeNull()
  })
})
