import '@linagora/twake-css/dist/utils.css'

import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import * as Sentry from '@sentry/react'
import './index.styl'
import { IntentsApp } from './IntentsApp'
import { store } from '@common/app/store'
import { initSentry } from '@common/app/sentry'
import { config, configErrors } from '@common/config'
import { configureAuth } from '@linagora/twake-oidc'
import { intentsRedirectUri } from './features/intentPath'
import { reportLoginRequired } from './features/loginRequired'

// The entry of the intents page, its own app (apps/intents): nginx serves it
// for /intents and every path under it, so the intents page never loads
// Contacts and Contacts (apps/private) never loads the intents page. Another
// app of the Workplace (Twake Mail, Twake Calendar) frames it for a
// cozy-stack intent.

// Null without a usable configuration: the intents page then says it failed
const intentsRedirect =
  configErrors.length === 0 ? intentsRedirectUri(config.SSO_REDIRECT_URI) : null

if (configErrors.length > 0) {
  console.error(
    '[Config] Invalid runtime configuration (.env.js)',
    configErrors
  )
}

initSentry()
configureAuth({
  ssoUrl: config.SSO_BASE_URL,
  clientId: config.SSO_CLIENT_ID,
  scope: config.SSO_SCOPE,
  // The intents page has its own callback, which any page may frame, unlike
  // the callback of Contacts
  redirectUri: intentsRedirect ?? '',
  postLogoutRedirectUri: config.SSO_POST_LOGOUT_REDIRECT ?? '',
  apiUrl: config.SIDE_SERVICE_BASE_URL,
  // Framed by another app: its sign in shows no SSO page and leaves no
  // history entry
  framed: () => true,
  // Framed, an ended session never navigates the frame: the page tells its
  // client
  onLoginRequired: reportLoginRequired
})

const container = document.getElementById('root')
if (!container) throw new Error('Root element not found')

createRoot(container).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary>
      <Provider store={store}>
        <IntentsApp canSignIn={intentsRedirect !== null} />
      </Provider>
    </Sentry.ErrorBoundary>
  </React.StrictMode>
)
