import { setupStore } from '@common/app/store'
import {
  fetchAddressBooks,
  fetchContactsPage
} from '@common/features/Contacts/ContactsDao'
import type {
  AddressBook,
  Contact,
  ContactEntry
} from '@common/features/Contacts/contactsTypes'
import { fetchCurrentUser } from '@common/features/User/UserDao'
import en from '@common/locales/en.json'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import {
  LoginRequiredError,
  signInSilently,
  signInWithPopup
} from '@linagora/twake-oidc'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { PhoneEmbedPage } from './PhoneEmbedPage'

const requestCall = vi.hoisted(() => vi.fn())
vi.mock('@linagora/twake-embed', () => ({
  connectToTwakeSpace: () => ({ requestCall, disconnect: vi.fn() })
}))
vi.mock('@linagora/twake-oidc', async importOriginal => ({
  ...(await importOriginal<typeof import('@linagora/twake-oidc')>()),
  signInSilently: vi.fn(),
  signInWithPopup: vi.fn()
}))
vi.mock('@common/features/User/UserDao')
vi.mock('@common/features/Contacts/ContactsDao')

const session = {
  tokenSet: {},
  userinfo: { sub: 'me' }
} as unknown as Awaited<ReturnType<typeof signInSilently>>

const entry = (id: string, fields: Partial<Contact> = {}): ContactEntry => ({
  addressBookId: 'dab',
  contact: { id, displayName: id, emails: [], ...fields }
})
const alice = entry('Alice', {
  phones: [{ type: 'work', value: '+33123456789' }],
  passthroughProps: [['x-twake-phone-extension', {}, 'unknown', '102']]
})
const carol = entry('Carol', { phones: [{ type: null, value: '+33611' }] })

const renderPage = (): void => {
  render(
    <Provider store={setupStore()}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <PhoneEmbedPage />
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
}

describe('PhoneEmbedPage', () => {
  beforeEach(() => {
    vi.mocked(signInSilently).mockResolvedValue(session)
    vi.mocked(fetchCurrentUser).mockResolvedValue({
      id: 'me',
      firstname: 'Me',
      lastname: 'Me',
      preferredEmail: 'me@example.com'
    } as unknown as Awaited<ReturnType<typeof fetchCurrentUser>>)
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
      entries: [alice],
      next: null
    })
  })

  it('sends the name and the numbers to the host on a click on call', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Call Alice' }))
    expect(requestCall).toHaveBeenCalledWith('Alice', [
      { kind: 'extension', value: '102' },
      { kind: 'public', value: '+33123456789' }
    ])
  })

  it('shortens a name too long for the message to the host', async () => {
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [entry('x'.repeat(300), { phones: carol.contact.phones })],
      next: null
    })
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: /^Call x/ }))
    expect(requestCall).toHaveBeenCalledWith('x'.repeat(256), [
      { kind: 'public', value: '+33611' }
    ])
  })

  it('signs in from a popup when the SSO needs the user', async () => {
    vi.mocked(signInSilently).mockRejectedValue(new LoginRequiredError('/'))
    vi.mocked(signInWithPopup).mockResolvedValue(session)
    renderPage()
    const button = await screen.findByRole('button', { name: 'Sign in' })
    expect(signInWithPopup).not.toHaveBeenCalled()
    fireEvent.click(button)
    expect(await screen.findByText('Alice')).toBeInTheDocument()
  })

  it.each([
    ['popup closed', false],
    ['popup blocked', true],
    ['invalid_grant', true]
  ])('after %s in the popup, shows an error: %s', async (reason, shown) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(signInSilently).mockRejectedValue(new LoginRequiredError('/'))
    vi.mocked(signInWithPopup).mockRejectedValue(new Error(reason))
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Sign in' }))
    await act(async () => {})
    expect(screen.queryAllByRole('alert')).toHaveLength(shown ? 1 : 0)
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeVisible()
    consoleError.mockRestore()
  })

  it('shows an error when the sign-in fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(signInSilently).mockRejectedValue(new Error('no answer'))
    renderPage()
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(en.error.signIn)
    )
    consoleError.mockRestore()
  })
})
