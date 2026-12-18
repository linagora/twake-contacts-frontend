import { useAppSelector } from '@common/app/hooks'
import type { RootState } from '@common/app/store'
import { Loading } from '@common/components/Loading/Loading'
import { selectWritableBooks } from '@common/features/Contacts/contactsSelectors'
import { onSessionEndedElsewhere } from '@linagora/twake-oidc'
import * as Sentry from '@sentry/react'
import type { IntentServiceAPI } from 'cozy-interapp'
import type { JSX } from 'react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import {
  IntentMessageScreen,
  RejectedIntent,
  type RejectedIntentProps
} from './IntentFrame'
import { hasLoginRequired, subscribeLoginRequired } from './loginRequired'
import { isNewContactIntent, parseNewContactData } from './newContactIntent'
import { NewContactIntentPage } from './NewContactIntentPage'
import { useIntentService } from './useIntentService'

/**
 * Whether the session ended: another tab ended it, or the server answered
 * 401 (onLoginRequired of index.tsx). The frame never shows the SSO: the page
 * says it and the client is told.
 */
function useSessionEnded(): boolean {
  const [hasEndedElsewhere, setHasEndedElsewhere] = useState(false)
  useEffect(() => onSessionEndedElsewhere(() => setHasEndedElsewhere(true)), [])
  const isLoginRequired = useSyncExternalStore(
    subscribeLoginRequired,
    hasLoginRequired
  )
  return hasEndedElsewhere || isLoginRequired
}

/**
 * The user or their books could not be loaded with the sign-in (IntentsApp),
 * or none can hold a new contact
 */
const hasLoadFailed = (state: RootState): boolean =>
  Boolean(state.user.error) ||
  Boolean(state.contacts.addressBooksFailed) ||
  selectWritableBooks(state).length === 0

interface PageState {
  /** And no save is in flight, whose outcome decides */
  hasSessionEnded: boolean
  hasLoadFailed: boolean
}

// Why the intent the client sent cannot be served, null when it can
function rejectionOf(
  service: IntentServiceAPI,
  { hasSessionEnded, hasLoadFailed }: PageState
): Omit<RejectedIntentProps, 'service'> | null {
  const { action, type } = service.getIntent().attributes
  if (hasSessionEnded) {
    return { message: 'sessionExpired', error: 'The session has ended' }
  }
  if (!isNewContactIntent(action, type)) {
    return {
      message: 'unsupported',
      error: `Twake Contacts does not handle ${action} ${type}`
    }
  }
  if (hasLoadFailed) {
    return {
      message: 'failed',
      error: 'Twake Contacts could not load the address books of the user'
    }
  }
  return null
}

/**
 * The `/intents?intent=<id>` page, signed in: the service of an intent
 * another app (Twake Mail, Twake Calendar) started with cozy-interapp.
 * Twake Contacts serves `CREATE io.cozy.contacts`, a new contact from an
 * e-mail address (newContactIntent.ts). A crash of the form is reported to
 * Sentry and fails the intent. Used by IntentsApp.
 */
export function IntentPage({ intentId }: { intentId: string }): JSX.Element {
  const state = useIntentService(intentId)
  const hasSessionEnded = useSessionEnded()
  const isLoadFailed = useAppSelector(hasLoadFailed)
  // A save sent to the server: the contact may be created, so its outcome,
  // not the end of the session, decides what the client gets
  const [isSaving, setIsSaving] = useState(false)

  if (state.status === 'loading') return <Loading />
  if (state.status === 'failed') {
    return <IntentMessageScreen message={state.error} />
  }

  const { service } = state
  const rejection = rejectionOf(service, {
    hasSessionEnded: hasSessionEnded && !isSaving,
    hasLoadFailed: isLoadFailed
  })
  if (rejection !== null) {
    return <RejectedIntent service={service} {...rejection} />
  }
  // Read once, when the client answered: later data never replaces the form
  const data = parseNewContactData(state.data)
  if (data === null) {
    return (
      <RejectedIntent
        service={service}
        message="invalidData"
        error="The data of the new contact has another shape"
      />
    )
  }
  return (
    <ErrorBoundary
      fallback={
        // Nothing of the error leaves the app
        <RejectedIntent
          service={service}
          message="failed"
          error="The new contact form of Twake Contacts failed"
        />
      }
      onError={(error, info) =>
        Sentry.captureException(error, {
          contexts: { react: { componentStack: info.componentStack } }
        })
      }
    >
      <NewContactIntentPage
        service={service}
        data={data}
        onSavingChange={setIsSaving}
      />
    </ErrorBoundary>
  )
}
