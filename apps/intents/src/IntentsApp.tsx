import { useAppSelector } from '@common/app/hooks'
import type { AppStore } from '@common/app/store'
import { config } from '@common/config'
import { Loading } from '@common/components/Loading/Loading'
import { fetchContacts } from '@common/features/Contacts/ContactsSlice'
import { ThemeSync } from '@common/features/Settings/ThemeSync'
import {
  getOpenPaasUserData,
  setTokens,
  setUserData,
  setUserError
} from '@common/features/User/UserSlice'
import type { userData as UserData } from '@common/features/User/userDataTypes'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import {
  completeLogin,
  getPendingReturnTo,
  LoginRequiredError,
  startLogin
} from '@linagora/twake-oidc'
import { dateLocales, isValidLanguage, locale } from '@private/i18n'
import { isRejected } from '@reduxjs/toolkit'
import type { JSX, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { useStore } from 'react-redux'
import { MemoryRouter } from 'react-router'
import I18n from 'twake-i18n'
import { IntentMessageScreen } from './features/IntentFrame'
import { IntentPage } from './features/IntentPage'
import { isIntentsCallbackPath, parseIntentPath } from './features/intentPath'

/** The page under /intents the browser loaded */
interface IntentsPage {
  /** Null on a path under `/intents` that serves no intent */
  intentId: string | null
  /** The SSO came back to `/intents/callback` for a login of an intent */
  isCallback: boolean
}

// On the callback, the intent is the one the pending login started from
function readIntentsPage(): IntentsPage {
  const { pathname, search } = window.location
  if (!isIntentsCallbackPath(pathname)) {
    return { intentId: parseIntentPath(pathname + search), isCallback: false }
  }
  const returnTo = getPendingReturnTo()
  return {
    intentId: returnTo === null ? null : parseIntentPath(returnTo),
    isCallback: true
  }
}

type Phase = 'callback' | 'ready' | 'login-required' | 'failed'

/** Puts the intent in the address, without a history entry */
function leaveCallback(intentId: string): void {
  window.history.replaceState(null, '', `/intents?intent=${intentId}`)
}

// The code exchanged, then the user and their address books loaded, as the
// callback of Contacts does: the form opens with them. A failed load is kept
// in the store, which the page tells the client (IntentPage)
async function completeIntentLogin(store: AppStore): Promise<Phase> {
  const { dispatch } = store
  try {
    const data = await completeLogin()
    if (data === null) return 'ready'
    // The claims' JSON index signature does not overlap the profile interface
    dispatch(setUserData(data.userinfo as unknown as UserData))
    dispatch(setTokens(data.tokenSet))
    const user = await dispatch(getOpenPaasUserData())
    const { openpaasId, domains } = store.getState().user.userData
    if (isRejected(user) || !openpaasId) {
      dispatch(setUserError('error.loadUser'))
      return 'ready'
    }
    await dispatch(fetchContacts({ userId: openpaasId, domains }))
    return 'ready'
  } catch (error: unknown) {
    if (error instanceof LoginRequiredError) return 'login-required'
    console.error('[intents] Login callback failed', error)
    return 'failed'
  }
}

/**
 * On the callback, exchanges the code once (the ref keeps it to once under
 * StrictMode), then puts the intent back in the address
 */
function useCallbackExchange(
  phase: Phase,
  intentId: string,
  setPhase: (phase: Phase) => void
): void {
  const store = useStore() as AppStore
  const hasRunRef = useRef(false)
  useEffect(() => {
    if (phase !== 'callback' || hasRunRef.current) return
    hasRunRef.current = true
    const exchange = async (): Promise<void> => {
      const next = await completeIntentLogin(store)
      leaveCallback(intentId)
      setPhase(next)
    }
    void exchange()
  }, [phase, intentId, store, setPhase])
}

/**
 * Not signed in: goes to the SSO once, silently (`framed` in index.tsx),
 * which comes back to /intents/callback
 */
function useSilentLogin(
  phase: Phase,
  isSignedIn: boolean,
  setPhase: (phase: Phase) => void
): void {
  const hasRunRef = useRef(false)
  useEffect(() => {
    if (phase !== 'ready' || isSignedIn || hasRunRef.current) return
    hasRunRef.current = true
    const signIn = async (): Promise<void> => {
      try {
        await startLogin()
      } catch (error: unknown) {
        console.error('[intents] The SSO cannot be reached', error)
        setPhase('failed')
      }
    }
    void signIn()
  }, [phase, isSignedIn, setPhase])
}

/**
 * The silent sign-in of the frame (`prompt=none`: a frame never shows the
 * login form of the SSO), then the intent. A session the SSO cannot renew
 * without the user says so in the frame.
 */
function IntentsLogin({
  intentId,
  isCallback
}: {
  intentId: string
  isCallback: boolean
}): JSX.Element {
  const isSignedIn = useAppSelector(state => Boolean(state.user.tokens))
  const [phase, setPhase] = useState<Phase>(isCallback ? 'callback' : 'ready')
  useCallbackExchange(phase, intentId, setPhase)
  useSilentLogin(phase, isSignedIn, setPhase)

  if (phase === 'login-required') {
    return <IntentMessageScreen message="sessionExpired" />
  }
  if (phase === 'failed') return <IntentMessageScreen message="failed" />
  if (phase === 'callback' || !isSignedIn) return <Loading />
  // The form links and navigates (ContactForm): in memory, the frame never
  // leaves the intent
  return (
    <MemoryRouter>
      <IntentPage intentId={intentId} />
    </MemoryRouter>
  )
}

function IntentsPageContent({
  page,
  canSignIn
}: {
  page: IntentsPage
  canSignIn: boolean
}): JSX.Element {
  if (page.intentId === null) {
    return <IntentMessageScreen message="unavailable" />
  }
  if (!canSignIn) return <IntentMessageScreen message="failed" />
  return <IntentsLogin intentId={page.intentId} isCallback={page.isCallback} />
}

/** The language of the user once loaded, else of the deployment */
function IntentsI18n({ children }: { children: ReactNode }): JSX.Element {
  const userLanguage = useAppSelector(state => state.user.coreConfig.language)
  const lang =
    [userLanguage, localStorage.getItem('lang'), config.LANG].find(l =>
      isValidLanguage(l)
    ) ?? 'en'

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <I18n
      dictRequire={(code: keyof typeof locale) => locale[code]}
      lang={lang}
      locales={dateLocales}
      overrides={config.I18N_OVERRIDES}
    >
      {children}
    </I18n>
  )
}

/**
 * The `/intents` page, framed by the app that started a cozy-stack intent
 * (Twake Mail, Twake Calendar): the theme and texts of Contacts, no Twake
 * bar, never Contacts itself. Every path under `/intents` shows the intent or
 * why it cannot be served. Without a redirect URI to come back to from the
 * SSO (`canSignIn` false, index.tsx), it says it failed.
 */
export function IntentsApp({
  canSignIn = true
}: {
  canSignIn?: boolean
}): JSX.Element {
  const [page] = useState(readIntentsPage)
  return (
    <TwakeMuiThemeProvider>
      <ThemeSync />
      <IntentsI18n>
        <IntentsPageContent page={page} canSignIn={canSignIn} />
      </IntentsI18n>
    </TwakeMuiThemeProvider>
  )
}
