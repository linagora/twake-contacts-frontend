import { config } from '@common/config'
import { useAppSelector } from '@common/app/hooks'
import { Error as ErrorPage } from '@common/components/Error/Error'
import { ThemeSync } from '@common/features/Settings/ThemeSync'
import { Stack, TwakeMuiThemeProvider } from '@linagora/twake-mui'
import * as Sentry from '@sentry/react'
import { useEffect } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import I18n from 'twake-i18n'
import { dateLocales, isValidLanguage, locale } from './i18n'

/** The theme, the language and the crash page of every page of the app. */
export function AppProviders({
  children,
  retryPath
}: {
  children: React.ReactNode
  /** The page to load again after a crash, the home page by default */
  retryPath?: string
}): React.JSX.Element {
  const userLanguage = useAppSelector(state => state.user.coreConfig.language)
  const settingsLanguage = useAppSelector(state => state.settings.language)
  const savedLang = localStorage.getItem('lang')
  const defaultLang = config.LANG

  const lang =
    [userLanguage, settingsLanguage, savedLang, defaultLang].find(
      l => !!l && isValidLanguage(l)
    ) || 'en'

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <TwakeMuiThemeProvider>
      <ThemeSync />
      <I18n
        dictRequire={(lang: keyof typeof locale) => locale[lang]}
        lang={lang}
        locales={dateLocales}
        overrides={config.I18N_OVERRIDES}
      >
        <Stack className="u-h-100">
          <ErrorBoundary
            FallbackComponent={({ error }) => (
              <ErrorPage
                isCrashFallback
                errorBoundaryMessage={error as Error}
                retryPath={retryPath}
              />
            )}
            onError={(error, errorInfo) => {
              Sentry.captureException(error, {
                contexts: {
                  react: {
                    componentStack: errorInfo.componentStack
                  }
                }
              })
            }}
          >
            {children}
          </ErrorBoundary>
        </Stack>
      </I18n>
    </TwakeMuiThemeProvider>
  )
}
