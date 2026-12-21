import { act, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import * as Sentry from '@sentry/react'
import { setupStore } from '@common/app/store'
import { setLanguage } from '@common/features/Settings/SettingsSlice'
import { TwakeBarHeader } from '@common/components/TwakeBarHeader/TwakeBarHeader'
import type { I18nOverrides } from '@common/config'
import { useI18n } from 'twake-i18n'
import App from './App'

const i18nOverrides = vi.hoisted(() => ({
  value: undefined as I18nOverrides | undefined
}))
vi.mock('@common/config', async importOriginal => {
  const actual = await importOriginal<typeof import('@common/config')>()
  return {
    ...actual,
    config: {
      ...actual.config,
      get I18N_OVERRIDES() {
        return i18nOverrides.value
      }
    }
  }
})

vi.mock('@common/features/User/useInitializeApp', () => ({
  useInitializeApp: vi.fn()
}))
vi.mock('@linagora/twake-mui', () => ({
  TwakeMuiThemeProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  Stack: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Box: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useColorScheme: () => ({ mode: 'light', systemMode: 'light' }),
  useApplyColorScheme: () => vi.fn()
}))
vi.mock('@sentry/react', () => ({ captureException: vi.fn() }))
vi.mock('@common/components/Error/Error', () => ({
  Error: ({
    isCrashFallback,
    errorBoundaryMessage
  }: {
    isCrashFallback: boolean
    errorBoundaryMessage: Error
  }) => (
    <div role="alert">{isCrashFallback && errorBoundaryMessage.message}</div>
  )
}))
vi.mock('@common/components/Loading/Loading', () => ({ Loading: () => null }))
vi.mock('@common/components/TwakeBarHeader/TwakeBarHeader', () => ({
  TwakeBarHeader: vi.fn(() => <div data-testid="header" />)
}))
vi.mock('@common/websocket/WebSocketGate', () => ({
  WebSocketGate: () => null
}))
const TeamColumn = (): React.JSX.Element => {
  const { t } = useI18n()
  return (
    <>
      <p>{t('contacts.team')}</p>
      <p>{t('contacts.phone')}</p>
    </>
  )
}
vi.mock('@common/features/MailComposer/MailComposerProvider', () => ({
  MailComposerProvider: ({ children }: { children: React.ReactNode }) =>
    children
}))
vi.mock('@common/features/ChatIntent/ChatIntentProvider', () => ({
  ChatIntentProvider: ({ children }: { children: React.ReactNode }) => children
}))
vi.mock('./AppRoutes', () => ({
  AppRoutes: () => (
    <div data-testid="routes">
      <TeamColumn />
    </div>
  )
}))

describe('App error boundary', () => {
  it('renders the header and routed content normally', () => {
    render(
      <Provider store={setupStore()}>
        <App />
      </Provider>
    )
    expect(screen.getByTestId('header')).toBeInTheDocument()
    expect(screen.getByTestId('routes')).toBeInTheDocument()
  })

  it('shows the crash fallback and reports header render errors to Sentry', () => {
    const error = new Error('Header render failed')
    vi.mocked(TwakeBarHeader).mockImplementation(() => {
      throw error
    })
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      render(
        <Provider store={setupStore()}>
          <App />
        </Provider>
      )
      expect(screen.getByRole('alert')).toHaveTextContent(error.message)
      expect(screen.queryByTestId('routes')).not.toBeInTheDocument()
      expect(Sentry.captureException).toHaveBeenCalledWith(error, {
        contexts: { react: { componentStack: expect.any(String) as unknown } }
      })
    } finally {
      consoleError.mockRestore()
      vi.mocked(TwakeBarHeader).mockImplementation(() => (
        <div data-testid="header" />
      ))
    }
  })
})

describe('App language', () => {
  afterEach(() => {
    localStorage.removeItem('lang')
    document.documentElement.lang = 'en'
  })

  it('declares the interface language on the document', () => {
    const store = setupStore()
    store.dispatch(setLanguage('fr'))
    render(
      <Provider store={store}>
        <App />
      </Provider>
    )
    expect(document.documentElement.lang).toBe('fr')

    act(() => {
      store.dispatch(setLanguage('ru'))
    })
    expect(document.documentElement.lang).toBe('ru')
  })

  it('declares English by default', () => {
    document.documentElement.lang = ''
    render(
      <Provider store={setupStore()}>
        <App />
      </Provider>
    )
    expect(document.documentElement.lang).toBe('en')
  })
})

describe('App wording of the deployment', () => {
  const renderApp = (language = 'en'): void => {
    const store = setupStore()
    store.dispatch(setLanguage(language))
    render(
      <Provider store={store}>
        <App />
      </Provider>
    )
  }

  afterEach(() => {
    i18nOverrides.value = undefined
  })

  it('shows the texts of the product without i18n-overrides.js', () => {
    renderApp()
    expect(screen.getByText('Team')).toBeInTheDocument()
  })

  it('shows the texts of the deployment in the language of the user', () => {
    i18nOverrides.value = {
      en: { 'contacts.team': 'Unit' },
      fr: { 'contacts.team': 'Unité' }
    }
    renderApp('fr')
    expect(screen.getByText('Unité')).toBeInTheDocument()
    expect(screen.getByText('Téléphone')).toBeInTheDocument()
  })
})
