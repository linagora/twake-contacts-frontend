import { setupStore } from '@common/app/store'
import type { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { openMailComposer } from '@common/utils/mailSpaUrl'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import type { App, Sdk } from '@linagora/twake-sdk'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { ChatDockInset } from '@common/features/ChatIntent/ChatIntentProvider'
import { startMailCompose, type MailComposeEvents } from './mailComposeIntent'
import { MailComposerProvider } from './MailComposerProvider'
import { useMailComposer } from './useMailComposer'

const mockConfig = vi.hoisted((): Record<string, unknown> => ({}))
vi.mock('@common/config', async importOriginal => {
  const actual = await importOriginal<typeof import('@common/config')>()
  return { ...actual, config: Object.assign(mockConfig, actual.config) }
})
// null: the breakpoints of the test window (desktop)
const mockIsMobile = vi.hoisted((): { value: boolean | null } => ({
  value: null
}))
vi.mock('@linagora/twake-mui', async importOriginal => {
  const actual = await importOriginal<typeof import('@linagora/twake-mui')>()
  return {
    ...actual,
    useBreakpoints: (): ReturnType<typeof actual.useBreakpoints> => {
      const breakpoints = actual.useBreakpoints()
      return mockIsMobile.value === null
        ? breakpoints
        : { ...breakpoints, isMobile: mockIsMobile.value }
    }
  }
})
vi.mock('@common/utils/mailSpaUrl')
vi.mock('@common/utils/sdkSession')
vi.mock('./mailComposeIntent', async importOriginal => ({
  ...(await importOriginal<typeof import('./mailComposeIntent')>()),
  startMailCompose: vi.fn()
}))

const mailApp = {
  slug: 'mailng',
  intents: [{ action: 'CREATE', type: ['io.cozy.mails'], href: '/intents' }]
} as unknown as App

interface Started {
  resolve: (result: unknown) => void
  reject: (error: Error) => void
  stop: ReturnType<typeof vi.fn>
  events: MailComposeEvents
}

let started: Started[] = []

const mockStartMailCompose = (): void => {
  vi.mocked(startMailCompose).mockImplementation(
    (_sdk, _container, { events }) => {
      let resolve!: (result: unknown) => void
      let reject!: (error: Error) => void
      const promise = new Promise((_resolve, _reject) => {
        resolve = _resolve
        reject = _reject
      })
      const stop = vi.fn()
      started.push({ resolve, reject, stop, events })
      return Object.assign(promise, { stop, sendData: vi.fn() })
    }
  )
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

interface Rendered {
  sdk: Sdk
  getAllApps: ReturnType<typeof vi.fn>
}

const renderProvider = (apps: App[], chatDockInset = 0): Rendered => {
  const getAllApps = vi.fn().mockResolvedValue(apps)
  const sdk = { getAllApps } as unknown as Sdk
  vi.mocked(ensureSdkSignedIn).mockResolvedValue(sdk)
  const store = setupStore({
    user: {
      userData: {
        openpaasId: 'u1',
        email: 'me@twake.app',
        workplaceFqdn: 'me.twake.app'
      },
      tokens: { id_token: 'id-token' }
    } as unknown as UserState
  })
  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <ChatDockInset.Provider value={chatDockInset}>
            <MailComposerProvider>
              <Compose />
            </MailComposerProvider>
          </ChatDockInset.Provider>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
  return { sdk, getAllApps }
}

// The apps read, the provider knows whether to open the dialog
const waitForApps = async ({ getAllApps }: Rendered): Promise<void> => {
  await waitFor(() => expect(getAllApps).toHaveBeenCalled())
  await flush()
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
    mockIsMobile.value = null
    mockStartMailCompose()
    mockConfig.MAIL_SPA_URL = 'https://mail.example.com/mailto/?uri={target}'
  })

  it('opens a new tab when no installed app serves the composer intent', async () => {
    await waitForApps(renderProvider([]))

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))

    expect(openMailComposer).toHaveBeenCalledWith('alice@example.com', {
      workplaceFqdn: 'me.twake.app'
    })
    expect(startMailCompose).not.toHaveBeenCalled()
  })

  it('shows Twake Mail in a dialog and tells the email was sent', async () => {
    const rendered = renderProvider([mailApp])
    expect(ensureSdkSignedIn).toHaveBeenCalledWith(
      'https://me.twake.app',
      'id-token'
    )
    await waitForApps(rendered)
    const { events, resolve } = await openComposer()

    expect(startMailCompose).toHaveBeenCalledWith(
      rendered.sdk,
      screen.getByTestId('mail-composer-frame'),
      expect.objectContaining({
        to: ['alice@example.com'],
        frameTitle: 'Twake Mail'
      })
    )
    expect(openMailComposer).not.toHaveBeenCalled()
    // A skeleton of the composer shows while Twake Mail loads, hidden
    expect(screen.queryByRole('dialog')).toBeInTheDocument()
    expect(screen.queryByRole('progressbar')).toBe(null)
    // Laid out under the skeleton, at its width, out of reach of the keyboard
    const frame = screen.getByTestId('mail-composer-frame')
    expect(frame).not.toHaveClass('u-hide')
    expect(frame).toHaveClass('u-pos-absolute')
    expect(frame).toHaveAttribute('inert')
    const skeleton = screen.getByTestId('mail-composer-skeleton')
    expect(screen.getByRole('status')).toHaveTextContent('Opening Twake Mail…')
    expect(skeleton).toHaveTextContent('alice@example.com')
    expect(skeleton).toHaveTextContent('Subject')
    expect(skeleton).toHaveTextContent('Opening Twake Mail…')
    // The dialog moves by Mail's header, over the frame
    expect(screen.getByRole('dialog')).toContainElement(
      screen.getByTestId('mail-composer-drag-handle')
    )

    act(() => {
      events.onReadyToUse()
      events.onHideCross()
    })
    expect(frame).not.toHaveClass('u-pos-absolute')
    expect(frame).not.toHaveAttribute('inert')
    expect(screen.queryByTestId('mail-composer-skeleton')).toBe(null)
    expect(screen.queryByRole('button', { name: 'Close' })).toBe(null)
    expect(
      screen.queryByTestId('mail-composer-drag-handle')
    ).toBeInTheDocument()

    resolve({ status: 'sent' })
    await flush()
    expect(await screen.findByText('Email sent')).toBeInTheDocument()
    expect(screen.queryByTestId('mail-composer-frame')).toBe(null)
  })

  it('docks the composer at the left of the open chats', async () => {
    await waitForApps(renderProvider([mailApp], 600))
    await openComposer()

    const dialog = screen.getByRole('dialog', { name: 'New email' })
    expect(getComputedStyle(dialog).marginRight).toBe('600px')
  })

  it('tells the email was kept in the drafts', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { resolve } = await openComposer()

    resolve({ status: 'draft', draftId: 'd1' })
    await flush()

    expect(await screen.findByText('Email saved in drafts')).toBeInTheDocument()
  })

  it('offers the new tab when Twake Mail cannot be shown', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { reject, stop } = await openComposer()

    reject(new Error('Unable to find a service'))
    await flush()

    expect(
      screen.getByText('Twake Mail could not be opened here.')
    ).toBeInTheDocument()
    expect(stop).toHaveBeenCalled()
    // Its visible title moves it: no handle over a frame that is gone
    expect(screen.queryByTestId('mail-composer-drag-handle')).toBe(null)
    fireEvent.click(
      screen.getByRole('button', { name: 'Open Twake Mail in a new tab' })
    )
    expect(openMailComposer).toHaveBeenCalledWith('alice@example.com', {
      workplaceFqdn: 'me.twake.app'
    })
    await waitFor(() =>
      expect(screen.queryByTestId('mail-composer-frame')).toBe(null)
    )
  })

  it('closes the composer from its close button while Twake Mail loads', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(stop).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByTestId('mail-composer-frame')).toBe(null)
    )
  })

  it('lays no drag handle over Twake Mail on mobile', async () => {
    mockIsMobile.value = true
    await waitForApps(renderProvider([mailApp]))
    const { events } = await openComposer()

    act(() => events.onReadyToUse())

    expect(screen.getByTestId('mail-composer-frame')).not.toHaveClass('u-hide')
    expect(screen.queryByTestId('mail-composer-drag-handle')).toBe(null)
  })

  it('leaves the contacts usable beside the composer', async () => {
    await waitForApps(renderProvider([mailApp]))
    await openComposer()

    const dialog = screen.getByRole('dialog', { name: 'New email' })
    expect(dialog.getAttribute('aria-modal')).toBe('false')
    expect(screen.getByRole('button', { name: 'compose' })).toBeInTheDocument()
  })

  it('keeps the email being written on Escape', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    await flush()

    expect(stop).not.toHaveBeenCalled()
    expect(screen.getByTestId('mail-composer-frame')).toBeInTheDocument()
  })

  it('keeps the email being written when the user asks for another', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Keep writing' }))
    await flush()

    expect(stop).not.toHaveBeenCalled()
    expect(started).toHaveLength(1)
  })

  it('writes the other email in place of the one being written', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { stop } = await openComposer()

    fireEvent.click(screen.getByRole('button', { name: 'compose' }))
    fireEvent.click(
      await screen.findByRole('button', { name: 'Close and write a new one' })
    )

    await waitFor(() => expect(started).toHaveLength(2))
    expect(stop).toHaveBeenCalled()
  })

  it('opens the other email when the one being written closes first', async () => {
    await waitForApps(renderProvider([mailApp]))
    const { resolve } = await openComposer()
    fireEvent.click(screen.getByRole('button', { name: 'compose' }))
    await screen.findByRole('button', { name: 'Keep writing' })

    resolve({ status: 'sent' })

    await waitFor(() => expect(started).toHaveLength(2))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Keep writing' })).toBe(null)
    )
  })
})
