import {
  isThemeChoice,
  setHostTheme
} from '@common/features/Settings/SettingsSlice'
import { setUserError } from '@common/features/User/UserSlice'
import type { AppStore } from '@common/app/store'

export const PHONE_EMBED_PATH = '/embed/phone'

const FRESH_SESSION_MS = 60_000

/** The page is the list of contacts Twake Phone shows in a frame. */
export function isPhoneEmbed(): boolean {
  return (
    window.parent !== window &&
    window.location.pathname.replace(/\/+$/, '') === PHONE_EMBED_PATH
  )
}

/** `?theme=`: the theme Twake Phone shows around the page. */
export function readHostTheme(store: AppStore): void {
  const theme = new URLSearchParams(window.location.search).get('theme')
  if (isThemeChoice(theme)) store.dispatch(setHostTheme(theme))
}

/**
 * The server refused the token. A reload signs in again without a click. A
 * token refused right after a sign-in would reload for ever: it is an error.
 */
export function renewSession(store: AppStore): void {
  if (performance.now() > FRESH_SESSION_MS) {
    window.location.reload()
    return
  }
  store.dispatch(setUserError('error.signIn'))
}
