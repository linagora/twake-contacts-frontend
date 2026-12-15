import { setupStore } from '@common/app/store'
import type { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { getMailComposerUrl, openMailComposer } from '@common/utils/mailSpaUrl'
import {
  TwakeMuiThemeProvider,
  type IntentStartOptions
} from '@linagora/twake-mui'
import type { Intents } from 'cozy-interapp'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { makeIntents } from './mailComposeIntent'
import { MailComposerProvider } from './MailComposerProvider'
import { useMailComposer } from './useMailComposer'

vi.mock('@common/utils/mailSpaUrl')
vi.mock('./mailComposeIntent', async importOriginal => ({
  ...(await importOriginal<typeof import('./mailComposeIntent')>()),
  makeIntents: vi.fn()
}))

interface Started {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  stop: ReturnType<typeof vi.fn>
  options: IntentStartOptions
}

let started: Started[] = []
const create = vi.fn()

const mockIntents = (): void => {
  create.mockImplementation(() => ({
    start: (_element: HTMLElement, options: IntentStartOptions) => {
      let resolve!: (result: unknown) => void
      let reject!: (error: Error) => void
      const promise = new Promise((_resolve, _reject) => {
        resolve = _resolve
        reject = _reject
      })
      const stop = vi.fn()
      started.push({ resolve, reject, stop, options })
      return Object.assign(promise, { stop })
    }
  }))
  vi.mocked(makeIntents).mockReturnValue({ create } as unknown as Intents)
}

const flush = (): Promise<void> => act(() => Promise.resolve())

const Compose = (): React.JSX.Element => {
  const { composeMail } = useMailComposer()
  return (
    <button type="button" onClick={() => composeMail('alice@example.com')}>
      compose
    </button>
  )
}

const renderProvider = (idToken: string | null = 'id-token'): void => {
  const store = setupStore({
    user: {
      userData: {
        openpaasId: 'u1',
        email: 'alice@me.twake.app',
        workplaceFqdn: 'me.twake.app'
      },
      tokens: idToken ? { id_token: idToken } : null
    } as unknown as UserState
  })
  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <MailComposerProvider>
            <Compose />
          </MailComposerProvider>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
}

const openComposer = async (): Promise<Started> => {
  fireEvent.click(screen.getByRole('button', { name: 'compose' }))
  await waitFor(() => expect(started).toHaveLength(1))
  return started[0]
}

describe('MailComposerProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    started = []
    mockIntents()
    vi.mocked(getMailComposerUrl).mockReturnValue(
      'https://mail.example.com/mailto/?uri=mailto:alice@example.com'
    )
  })

  it('opens a new tab before the user is signed in', () => {
    renderProvider(null)

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))

    expect(openMailComposer).toHaveBeenCalledWith('alice@example.com', {
      workplaceFqdn: 'me.twake.app'
    })
    expect(create).not.toHaveBeenCalled()
  })

  it('shows Twake Mail in a dialog at once and tells the email was sent', async () => {
    renderProvider()
    expect(makeIntents).toHaveBeenCalledWith('https://me.twake.app', 'id-token')
    const { options, resolve } = await openComposer()

    expect(create).toHaveBeenCalledWith('CREATE', 'io.cozy.mails', {
      to: ['alice@example.com']
    })
    expect(options.title).toBe('New email')
    expect(openMailComposer).not.toHaveBeenCalled()
    // A skeleton of the composer shows while Twake Mail loads
    expect(
      screen.getByRole('dialog', { name: 'New email' })
    ).toBeInTheDocument()
    const skeleton = screen.getByTestId('mail-composer-skeleton')
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(skeleton).toHaveTextContent('Opening Twake Mail…')
    expect(skeleton).toHaveTextContent('alice@example.com')
    expect(skeleton).toHaveTextContent('Subject')
    // One close button, the one of the skeleton
    expect(screen.getAllByRole('button', { name: 'Close' })).toHaveLength(1)

    act(() => options.onReadyToUse())
    expect(screen.queryByTestId('mail-composer-skeleton')).toBe(null)
    // Twake Mail draws its own close button
    expect(screen.queryByRole('button', { name: 'Close' })).toBe(null)

    resolve({ status: 'sent' })
    await flush()
    expect(await screen.findByText('Email sent')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).toBe(null)
  })

  it('tells the email was kept in the drafts', async () => {
    renderProvider()
    const { resolve } = await openComposer()

    resolve({ status: 'draft', draftId: 'd1' })
    await flush()

    expect(await screen.findByText('Email saved in drafts')).toBeInTheDocument()
  })

  it('offers the new tab when the stack finds no app for the composer', async () => {
    renderProvider()
    const { reject, stop } = await openComposer()

    reject(new Error('Unable to find a service'))
    await flush()

    expect(screen.getByRole('alert')).toBeInTheDocument()
    expect(stop).toHaveBeenCalled()
    expect(getMailComposerUrl).toHaveBeenCalledWith('alice@example.com', {
      workplaceFqdn: 'me.twake.app'
    })
    expect(
      screen.getByRole('link', { name: 'Open in a new tab' })
    ).toHaveAttribute(
      'href',
      'https://mail.example.com/mailto/?uri=mailto:alice@example.com'
    )
  })

  it('stops the intent when the user closes the dialog while Twake Mail loads', async () => {
    renderProvider()
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(stop).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByRole('dialog')).toBe(null))
  })
})
