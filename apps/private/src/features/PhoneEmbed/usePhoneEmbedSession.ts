import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import {
  getOpenPaasUserData,
  setTokens,
  setUserData,
  setUserError
} from '@common/features/User/UserSlice'
import type { userData as UserData } from '@common/features/User/userDataTypes'
import {
  LoginRequiredError,
  signInSilently,
  signInWithPopup
} from '@linagora/twake-oidc'
import { useCallback, useEffect, useRef, useState } from 'react'

export interface PhoneEmbedSession {
  status: 'pending' | 'signed-in' | 'login-required' | 'failed'
  /** The last sign-in from the popup failed */
  popupFailed: boolean
  /** Opens the SSO in a popup: call it from a click */
  signIn: () => void
}

/** What signInWithPopup throws when the user closes the popup. */
const POPUP_CLOSED = 'popup closed'

function toStatus(session: {
  failed: boolean
  loginRequired: boolean
  signedIn: boolean
}): PhoneEmbedSession['status'] {
  if (session.failed) return 'failed'
  if (session.loginRequired) return 'login-required'
  return session.signedIn ? 'signed-in' : 'pending'
}

/**
 * Signs the framed page in with the session of the SSO. The SSO refuses to be
 * framed, so when it needs the user, they sign in from a popup.
 */
export function usePhoneEmbedSession(): PhoneEmbedSession {
  const dispatch = useAppDispatch()
  const signedIn = useAppSelector(state => !!state.user.userData.openpaasId)
  const failed = useAppSelector(state => !!state.user.error)
  const [loginRequired, setLoginRequired] = useState(false)
  const [popupFailed, setPopupFailed] = useState(false)
  const started = useRef(false)

  const signInWith = useCallback(
    async (method: typeof signInSilently): Promise<void> => {
      const { tokenSet, userinfo } = await method()
      setLoginRequired(false)
      // The claims' JSON index signature does not overlap the profile interface.
      dispatch(setUserData(userinfo as unknown as UserData))
      dispatch(setTokens(tokenSet))
      await dispatch(getOpenPaasUserData())
    },
    [dispatch]
  )

  useEffect(() => {
    if (started.current) return
    started.current = true
    signInWith(signInSilently).catch((error: unknown) => {
      if (error instanceof LoginRequiredError) {
        setLoginRequired(true)
        return
      }
      console.error('[Phone embed] sign-in failed', error)
      dispatch(setUserError('error.signIn'))
    })
  }, [dispatch, signInWith])

  const signIn = useCallback(() => {
    setPopupFailed(false)
    signInWith(signInWithPopup).catch((error: unknown) => {
      if (error instanceof Error && error.message === POPUP_CLOSED) return
      console.error('[Phone embed] sign-in from the popup failed', error)
      setPopupFailed(true)
    })
  }, [signInWith])

  return {
    status: toStatus({ failed, loginRequired, signedIn }),
    popupFailed,
    signIn
  }
}
