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
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  type RenderResult
} from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { PhoneEmbedPage } from './PhoneEmbedPage'

const { requestCall, stopLookup, onLookup, connectToTwakeSpace, settings } =
  vi.hoisted(() => {
    const requestCall = vi.fn()
    const stopLookup = vi.fn()
    const onLookup = vi.fn(
      (_find: (number: string) => Promise<string | null>) => stopLookup
    )
    return {
      requestCall,
      stopLookup,
      onLookup,
      connectToTwakeSpace: vi.fn((_options: unknown) => ({
        requestCall,
        onLookup,
        disconnect: vi.fn()
      })),
      settings: { PHONE_ORIGIN: undefined as string | undefined }
    }
  })
vi.mock('@linagora/twake-embed', () => ({ connectToTwakeSpace }))
vi.mock('@common/config', async importOriginal => {
  const actual = await importOriginal<typeof import('@common/config')>()
  return {
    ...actual,
    config: {
      ...actual.config,
      get PHONE_ORIGIN(): string | undefined {
        return settings.PHONE_ORIGIN
      }
    }
  }
})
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

const entry = (
  displayName: string,
  fields: Partial<Contact> = {}
): ContactEntry => ({
  addressBookId: 'dab',
  contact: {
    id: `card-of-${displayName}`,
    displayName,
    emails: [],
    ...fields
  }
})
const alice = entry('Alice', {
  phones: [{ type: 'work', value: '+33123456789' }],
  passthroughProps: [['x-twake-phone-extension', {}, 'unknown', '102']]
})
const carol = entry('Carol', { phones: [{ type: null, value: '+33611' }] })

const renderPage = (): RenderResult =>
  render(
    <Provider store={setupStore()}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <PhoneEmbedPage />
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )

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
    settings.PHONE_ORIGIN = undefined
    onLookup.mockClear()
    stopLookup.mockClear()
    connectToTwakeSpace.mockClear()
  })

  it('names the contact who has the number Twake Phone asks about', async () => {
    settings.PHONE_ORIGIN = 'https://phone.example.com'
    renderPage()
    await waitFor(() => expect(onLookup).toHaveBeenCalled())
    expect(connectToTwakeSpace).toHaveBeenCalledWith(
      expect.objectContaining({ hostOrigins: ['https://phone.example.com'] })
    )
    const find = onLookup.mock.lastCall?.[0]
    expect(await find?.('0123456789')).toBe('Alice')
    expect(await find?.('+33612345678')).toBeNull()
  })

  it('shortens a name too long for the answer', async () => {
    settings.PHONE_ORIGIN = 'https://phone.example.com'
    vi.mocked(fetchContactsPage).mockResolvedValue({
      entries: [entry('x'.repeat(300), { phones: alice.contact.phones })],
      next: null
    })
    renderPage()
    await waitFor(() => expect(onLookup).toHaveBeenCalled())
    expect(await onLookup.mock.lastCall?.[0]('+33123456789')).toBe(
      'x'.repeat(256)
    )
  })

  it('gives twake-embed no origin when the one of Phone is not set', async () => {
    renderPage()
    await screen.findByText('Alice')
    expect(connectToTwakeSpace).toHaveBeenCalledWith(
      expect.objectContaining({ hostOrigins: undefined })
    )
  })

  it('answers no question before the sign-in', async () => {
    settings.PHONE_ORIGIN = 'https://phone.example.com'
    vi.mocked(signInSilently).mockRejectedValue(new LoginRequiredError('/'))
    renderPage()
    await screen.findByRole('button', { name: 'Sign in' })
    expect(onLookup).not.toHaveBeenCalled()
  })

  it('stops answering when the page goes', async () => {
    settings.PHONE_ORIGIN = 'https://phone.example.com'
    const { unmount } = renderPage()
    await waitFor(() => expect(onLookup).toHaveBeenCalled())
    unmount()
    expect(stopLookup).toHaveBeenCalledTimes(onLookup.mock.calls.length)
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
