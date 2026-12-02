import { config } from '@common/config'
import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { api } from '@common/utils/apiUtils'
import { useCallback, useRef } from 'react'
import { parseMessage } from './messaging/parseMessage'
import { useSyncRegistrations } from './operations/useSyncRegistrations'
import { useWebSocketConnection } from '@linagora/twake-websocket'
import { WebSocketErrorSnackbar } from '@linagora/twake-websocket/components'
import { useI18n } from 'twake-i18n'

export function WebSocketGate(): React.JSX.Element | null {
  const { t } = useI18n()
  const dispatch = useAppDispatch()

  const isAuthenticated = useAppSelector(state =>
    Boolean(state.user.userData && state.user.tokens)
  )

  const onMessage = useCallback(
    (message: unknown) => parseMessage(message, dispatch),
    [dispatch]
  )
  const delayedRefreshTimersRef = useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map())
  const dispose = useCallback(() => {
    delayedRefreshTimersRef.current.forEach(timer => clearTimeout(timer))
    delayedRefreshTimersRef.current.clear()
  }, [])

  // Without WEBSOCKET_URL live updates are off (README): ask no ticket for a
  // socket that has nowhere to connect
  const connection = useWebSocketConnection({
    enabled: isAuthenticated && config.WEBSOCKET_URL !== undefined,
    url: config.WEBSOCKET_URL ?? '',
    api,
    onMessage: onMessage,
    onDisconnect: dispose,
    exposeOnWindow: true
  })

  useSyncRegistrations(connection)

  return (
    <WebSocketErrorSnackbar
      error={connection.error}
      onClose={connection.clearError}
      formatMessage={error =>
        t('websocket.error', {
          error: (error as ErrorEvent).message ?? error.type ?? 'unknown'
        })
      }
    />
  )
}
