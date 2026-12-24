import { setupStore } from '@common/app/store'
import {
  fetchAddressBooks,
  fetchContactsPage,
  searchContactsPage
} from '@common/features/Contacts/ContactsDao'
import type {
  AddressBook,
  Contact,
  ContactEntry
} from '@common/features/Contacts/contactsTypes'
import type { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { CallableContactList } from './CallableContactList'

vi.mock('@common/features/Contacts/ContactsDao')

const onCall = vi.fn()

const entry = (id: string, fields: Partial<Contact> = {}): ContactEntry => ({
  addressBookId: 'dab',
  contact: { id, displayName: id, emails: [], ...fields }
})
const alice = entry('Alice', {
  phones: [{ type: 'work', value: '+33123456789' }],
  passthroughProps: [['x-twake-phone-extension', {}, 'unknown', '102']]
})
const bob = entry('Bob')
const carol = entry('Carol', { phones: [{ type: null, value: '+33611' }] })

const renderList = (): void => {
  const store = setupStore({
    user: { userData: { openpaasId: 'me' } } as UserState
  })
  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <CallableContactList onCall={onCall} />
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
}

const search = (value: string): void => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value } })
}

describe('CallableContactList', () => {
  beforeEach(() => {
    vi.mocked(fetchAddressBooks).mockResolvedValue([
      {
        id: 'dab',
        userId: 'domain',
        name: 'Domain',
        contactsCount: 3,
        acl: [],
        canWrite: false
      } as unknown as AddressBook
    ])
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [alice, bob],
      next: null
    })
  })

  it('lists only the contacts that can be called', async () => {
    renderList()
    expect(await screen.findByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('102 · +33123456789')).toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
  })

  it('shows the picture of a member, and the initials of the others', async () => {
    const picture = 'https://alice.example.com/public/avatar?fallback=404'
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [
        entry('Alice', {
          phones: alice.contact.phones,
          passthroughProps: [['photo', {}, 'uri', picture]]
        }),
        carol
      ],
      next: null
    })
    renderList()
    await screen.findByText('Alice')
    const pictures = screen.getAllByRole('presentation')
    expect(pictures.map(img => img.getAttribute('src'))).toEqual([picture])
    expect(screen.getByText('C')).toBeInTheDocument()
  })

  it('shows the initials when the picture cannot be loaded', async () => {
    class BrokenImage {
      onerror?: () => void
      set src(_: string) {
        queueMicrotask(() => this.onerror?.())
      }
    }
    vi.stubGlobal('Image', BrokenImage)
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [
        entry('Alice', {
          phones: alice.contact.phones,
          passthroughProps: [
            ['photo', {}, 'uri', 'https://alice.example.com/public/avatar']
          ]
        })
      ],
      next: null
    })
    renderList()
    expect(await screen.findByText('A')).toBeInTheDocument()
    vi.unstubAllGlobals()
  })

  it('reads the next pages while too few contacts can be called', async () => {
    vi.mocked(fetchContactsPage)
      .mockResolvedValueOnce({ entries: [bob], next: 'cursor' })
      .mockResolvedValueOnce({ entries: [carol], next: null })
    renderList()
    expect(await screen.findByText('Carol')).toBeInTheDocument()
    expect(fetchContactsPage).toHaveBeenCalledTimes(2)
  })

  it('searches among the contacts that can be called', async () => {
    vi.mocked(searchContactsPage).mockResolvedValue({
      entries: [bob, carol],
      hasMore: false
    })
    renderList()
    await screen.findByText('Alice')
    search('o')
    expect(await screen.findByText('Carol')).toBeInTheDocument()
    expect(screen.queryByText('Alice')).not.toBeInTheDocument()
    expect(screen.queryByText('Bob')).not.toBeInTheDocument()
  })

  it('reads the next matches while too few of them can be called', async () => {
    vi.mocked(searchContactsPage)
      .mockResolvedValueOnce({ entries: [bob], hasMore: true })
      .mockResolvedValueOnce({ entries: [carol], hasMore: false })
    renderList()
    await screen.findByText('Alice')
    search('o')
    expect(await screen.findByText('Carol')).toBeInTheDocument()
    expect(
      vi.mocked(searchContactsPage).mock.calls.map(call => call[3])
    ).toEqual([0, 30])
  })

  it('keeps the failure of the address books during a search', async () => {
    vi.mocked(fetchAddressBooks).mockRejectedValue(new Error('down'))
    renderList()
    await screen.findByRole('button', { name: 'Try Again' })
    search('o')
    await act(() => new Promise(resolve => setTimeout(resolve, 400)))
    expect(screen.getByRole('button', { name: 'Try Again' })).toBeVisible()
    expect(
      screen.queryByText(en.contacts.search.noResults)
    ).not.toBeInTheDocument()
  })

  it('does not search again when more contacts are loaded', async () => {
    let sendPage: (page: { entries: ContactEntry[]; next: null }) => void
    vi.mocked(fetchContactsPage)
      .mockResolvedValueOnce({ entries: [alice], next: 'cursor' })
      .mockReturnValueOnce(new Promise(resolve => (sendPage = resolve)))
    vi.mocked(searchContactsPage).mockResolvedValue({
      entries: [carol],
      hasMore: false
    })
    renderList()
    await screen.findByText('Alice')
    search('o')
    await screen.findByText('Carol')
    await act(async () => {
      sendPage({ entries: [bob], next: null })
      await new Promise(resolve => setTimeout(resolve, 400))
    })
    expect(searchContactsPage).toHaveBeenCalledTimes(1)
  })

  it('says when a search fails', async () => {
    vi.mocked(searchContactsPage).mockRejectedValue(new Error('down'))
    renderList()
    await screen.findByText('Alice')
    search('o')
    expect(
      await screen.findByText(en.contacts.search.failed)
    ).toBeInTheDocument()
  })

  it('says when nobody can be called', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [bob],
      next: null
    })
    renderList()
    expect(
      await screen.findByText(en.contacts.phoneEmbed.empty)
    ).toBeInTheDocument()
  })

  it('loads the contacts again after a failure', async () => {
    vi.mocked(fetchContactsPage).mockRejectedValueOnce(new Error('down'))
    renderList()
    fireEvent.click(await screen.findByRole('button', { name: 'Try Again' }))
    expect(await screen.findByText('Alice')).toBeInTheDocument()
  })
})
