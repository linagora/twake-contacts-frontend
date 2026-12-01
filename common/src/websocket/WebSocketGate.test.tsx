import { setupStore } from '@common/app/store'
import en from '@common/locales/en.json'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import type { TokenSet } from '@linagora/twake-oidc'
import { act, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { WebSocketGate } from './WebSocketGate'

const mockConfig = vi.hoisted((): { WEBSOCKET_URL: string | undefined } => ({
  WEBSOCKET_URL: undefined
}))
vi.mock('@common/config', () => ({ config: mockConfig }))

const mockUseWebSocketConnection = vi.hoisted(() =>
  vi.fn(() => ({
    socketRef: { current: null },
    isOpen: false,
    epoch: 0,
    error: null as Event | null,
    clearError: vi.fn()
  }))
)
vi.mock('@linagora/twake-websocket', () => ({
  useWebSocketConnection: mockUseWebSocketConnection
}))

const renderGate = (authenticated: boolean): void => {
  const initialState = setupStore().getState()
  const store = setupStore({
    ...initialState,
    user: {
      ...initialState.user,
      tokens: authenticated ? ({ id_token: 'token' } as TokenSet) : null
    }
  })
  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n lang="en" dictRequire={() => en}>
          <WebSocketGate />
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
}

const lastEnabled = (): boolean | undefined =>
  (
    mockUseWebSocketConnection.mock.lastCall as unknown as
      [{ enabled: boolean; url: string }] | undefined
  )?.[0].enabled

describe('WebSocketGate', () => {
  beforeEach(() => {
    mockUseWebSocketConnection.mockClear()
  })

  it('does not enable the connection when WEBSOCKET_URL is not configured', () => {
    mockConfig.WEBSOCKET_URL = undefined

    renderGate(true)

    expect(lastEnabled()).toBe(false)
  })

  it('enables the connection when signed in and WEBSOCKET_URL is configured', () => {
    mockConfig.WEBSOCKET_URL = 'wss://ws.example.com'

    renderGate(true)

    expect(lastEnabled()).toBe(true)
    expect(mockUseWebSocketConnection).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: 'wss://ws.example.com' })
    )
  })

  it('does not enable the connection when signed out', () => {
    mockConfig.WEBSOCKET_URL = 'wss://ws.example.com'

    renderGate(false)

    expect(lastEnabled()).toBe(false)
  })

  it('shows a connection error that lasts', () => {
    vi.useFakeTimers()
    mockConfig.WEBSOCKET_URL = 'wss://ws.example.com'
    mockUseWebSocketConnection.mockReturnValue({
      socketRef: { current: null },
      isOpen: false,
      epoch: 0,
      error: new Event('error'),
      clearError: vi.fn()
    })

    renderGate(true)
    act(() => {
      vi.advanceTimersByTime(5_000)
    })

    expect(
      screen.queryByText('There was a problem with live updates: error')
    ).toBeInTheDocument()
    vi.useRealTimers()
  })
})
