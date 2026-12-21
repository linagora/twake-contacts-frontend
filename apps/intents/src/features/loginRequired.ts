// Framed, twake-oidc never goes to the SSO on a 401 of the server: it calls
// the onLoginRequired of the page (index.tsx), once per page load. Kept here,
// so that the intents page can tell the client (IntentPage).
let isLoginRequired = false
const listeners = new Set<() => void>()

/** Records that the session ended and tells the subscribers */
export function reportLoginRequired(): void {
  isLoginRequired = true
  listeners.forEach(listener => listener())
}

/** The `subscribe` of useSyncExternalStore in IntentPage */
export function subscribeLoginRequired(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => {
    listeners.delete(onChange)
  }
}

/** The `getSnapshot` of useSyncExternalStore in IntentPage */
export function hasLoginRequired(): boolean {
  return isLoginRequired
}
