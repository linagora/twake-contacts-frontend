import { setupStore } from '@common/app/store'
import { classifyAddressBooks } from '@common/features/Contacts/addressBookModel'
import {
  DEFAULT_ADDRESS_BOOK_ID,
  DEFAULT_CONTACT_SORT
} from '@common/features/Contacts/constants'
import {
  fetchContact,
  saveContact,
  searchContacts
} from '@common/features/Contacts/ContactsDao'
import type {
  Contact,
  ContactEntry,
  RawAddressBook
} from '@common/features/Contacts/contactsTypes'
import type { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { IntentServiceAPI } from 'cozy-interapp'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router'
import I18n from 'twake-i18n'
import { NewContactIntentPage } from './NewContactIntentPage'

vi.mock('@common/features/Contacts/ContactsDao')

interface FakeService {
  notifyReadyToUse: ReturnType<typeof vi.fn>
  hideCross: ReturnType<typeof vi.fn>
  resizeClient: ReturnType<typeof vi.fn>
  terminate: ReturnType<typeof vi.fn>
  cancel: ReturnType<typeof vi.fn>
  throw: ReturnType<typeof vi.fn>
}

const makeService = (): FakeService => ({
  notifyReadyToUse: vi.fn(),
  hideCross: vi.fn(),
  resizeClient: vi.fn(),
  terminate: vi.fn(),
  cancel: vi.fn(),
  throw: vi.fn()
})

// What ky rejects with: the status of the answer, when there is one
const httpError = (status: number): Error =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status } })

const existing = (email: string): ContactEntry => ({
  addressBookId: 'work',
  contact: {
    id: 'alice',
    displayName: 'Alice Martin',
    name: { givenName: 'Alice', familyName: 'Martin' },
    emails: [{ type: '', value: email }],
    phones: [],
    addresses: [],
    socialProfiles: []
  }
})

const book = (
  id: string,
  name: string
): RawAddressBook & { contacts: Contact[] } => ({
  id,
  userId: 'u1',
  name,
  contactsCount: 0,
  acl: [],
  canWrite: true,
  contacts: []
})

function renderIntent(
  data = { email: 'bob@example.com', name: 'Bob Dupont' }
): {
  service: FakeService
} {
  const store = setupStore({
    user: { userData: { openpaasId: 'u1' } } as UserState,
    contacts: {
      addressBooks: classifyAddressBooks({
        [DEFAULT_ADDRESS_BOOK_ID]: book(DEFAULT_ADDRESS_BOOK_ID, 'My contacts'),
        work: book('work', 'Work')
      }),
      listings: {},
      sort: DEFAULT_CONTACT_SORT,
      loading: false,
      error: null
    }
  })
  const service = makeService()
  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <MemoryRouter>
            <NewContactIntentPage
              service={service as Partial<IntentServiceAPI> as IntentServiceAPI}
              data={data}
              onSavingChange={() => undefined}
            />
          </MemoryRouter>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
  return { service }
}

const save = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Save' }))
}

// The close button of the dialog, not the one of the alert of an error
const close = (): void => {
  const button = screen
    .getAllByRole('button', { name: 'Close' })
    .find(candidate => !candidate.closest('[role="alert"]'))
  if (!button) throw new Error('No close button of the dialog')
  fireEvent.click(button)
}

// The card the first save wrote, as the server holds it
const savedCard = (): Contact => vi.mocked(saveContact).mock.calls[0][2]

describe('NewContactIntentPage', () => {
  beforeEach(() => {
    vi.mocked(searchContacts).mockResolvedValue([])
    vi.mocked(saveContact).mockImplementation((_user, _book, contact) =>
      Promise.resolve({ ...contact, etag: '"1"' })
    )
  })

  it('opens the form with the address and the name the client sent', () => {
    const { service } = renderIntent()

    expect(
      screen.getByRole('heading', { name: 'Create contact' })
    ).toBeInTheDocument()
    expect(screen.getByLabelText('First name')).toHaveValue('Bob')
    expect(screen.getByLabelText('Last name')).toHaveValue('Dupont')
    expect(screen.getByDisplayValue('bob@example.com')).toBeInTheDocument()
    expect(service.notifyReadyToUse).toHaveBeenCalledTimes(1)
    expect(service.hideCross).toHaveBeenCalledTimes(1)
  })

  it('gives the client the saved contact', async () => {
    const { service } = renderIntent()

    save()

    await waitFor(() => expect(service.terminate).toHaveBeenCalledTimes(1))
    const card = savedCard()
    expect(saveContact).toHaveBeenCalledWith(
      'u1',
      DEFAULT_ADDRESS_BOOK_ID,
      card,
      'create'
    )
    expect(service.terminate).toHaveBeenCalledWith({
      id: card.id,
      addressBookId: DEFAULT_ADDRESS_BOOK_ID,
      displayName: 'Bob Dupont',
      emails: ['bob@example.com'],
      url: `http://localhost/contacts/${DEFAULT_ADDRESS_BOOK_ID}/${card.id}`,
      duplicateEmails: []
    })
  })

  it('tells the client, not the form, that another contact has the address', async () => {
    vi.mocked(searchContacts).mockResolvedValue([existing('alice@example.com')])
    const { service } = renderIntent({
      email: 'alice@example.com',
      name: 'Alice'
    })

    expect(screen.queryByText(/already has this email address/)).toBe(null)
    save()

    await waitFor(() =>
      expect(service.terminate).toHaveBeenCalledWith(
        expect.objectContaining({ duplicateEmails: ['alice@example.com'] })
      )
    )
  })

  it('cancels the intent when the form is closed', () => {
    const { service } = renderIntent()

    close()

    expect(service.cancel).toHaveBeenCalledTimes(1)
    expect(service.terminate).not.toHaveBeenCalled()
    expect(saveContact).not.toHaveBeenCalled()
  })

  describe('when the answer of a save is lost', () => {
    beforeEach(() => {
      vi.mocked(saveContact).mockRejectedValueOnce(httpError(503))
    })

    it('keeps the form open, in the same address book', async () => {
      const { service } = renderIntent()

      save()

      expect(
        await screen.findByText('Failed to create contact')
      ).toBeInTheDocument()
      expect(
        screen.getByRole('combobox', { name: 'Address book' })
      ).toHaveAttribute('aria-disabled', 'true')
      expect(service.terminate).not.toHaveBeenCalled()
      expect(service.cancel).not.toHaveBeenCalled()
    })

    it('gives the client the card the first save stored, not a second one', async () => {
      const { service } = renderIntent()
      save()
      await screen.findByText('Failed to create contact')
      const stored = { ...savedCard(), displayName: 'Bob D.', etag: '"2"' }
      vi.mocked(saveContact).mockRejectedValueOnce(httpError(412))
      vi.mocked(fetchContact).mockResolvedValue(stored)

      save()

      await waitFor(() => expect(service.terminate).toHaveBeenCalledTimes(1))
      // the same card both times, never written over
      expect(saveContact).toHaveBeenCalledTimes(2)
      expect(vi.mocked(saveContact).mock.calls[1][2].id).toBe(stored.id)
      expect(vi.mocked(saveContact).mock.calls[1][3]).toBe('create')
      expect(service.terminate).toHaveBeenCalledWith(
        expect.objectContaining({ id: stored.id, displayName: 'Bob D.' })
      )
    })

    it('keeps the error shown when the stored card cannot be read', async () => {
      const { service } = renderIntent()
      save()
      await screen.findByText('Failed to create contact')
      vi.mocked(saveContact).mockRejectedValueOnce(httpError(412))
      vi.mocked(fetchContact).mockRejectedValue(httpError(500))

      save()

      await waitFor(() =>
        expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled()
      )
      expect(screen.getByText('Failed to create contact')).toBeInTheDocument()
      expect(service.terminate).not.toHaveBeenCalled()
    })

    it('gives the client the stored card when the form is then closed', async () => {
      const { service } = renderIntent()
      save()
      await screen.findByText('Failed to create contact')
      vi.mocked(fetchContact).mockResolvedValue(savedCard())

      close()

      await waitFor(() =>
        expect(service.terminate).toHaveBeenCalledWith(
          expect.objectContaining({ id: savedCard().id })
        )
      )
      expect(service.cancel).not.toHaveBeenCalled()
    })

    // what the read of the card answers, and the answer the client gets
    it.each([
      ['no card was stored (404)', 404, 'cancel'],
      ['it cannot tell whether a card was stored', 500, 'throw']
    ] as const)(
      'answers the client when the form is then closed and %s',
      async (_case, status, answer) => {
        const { service } = renderIntent()
        save()
        await screen.findByText('Failed to create contact')
        vi.mocked(fetchContact).mockRejectedValue(httpError(status))

        close()

        await waitFor(() => expect(service[answer]).toHaveBeenCalledTimes(1))
        expect(service.terminate).not.toHaveBeenCalled()
      }
    )
  })
})
