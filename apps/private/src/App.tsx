import { useAppSelector } from '@common/app/hooks'
import { Loading } from '@common/components/Loading/Loading'
import { TwakeBarHeader } from '@common/components/TwakeBarHeader/TwakeBarHeader'
import { MailComposerProvider } from '@common/features/MailComposer/MailComposerProvider'
import { useInitializeApp } from '@common/features/User/useInitializeApp'
import { Box } from '@linagora/twake-mui'
import { Suspense } from 'react'
import { BrowserRouter as Router } from 'react-router'

import { WebSocketGate } from '@common/websocket/WebSocketGate'
import { AppProviders } from './AppProviders'
import { AppRoutes } from './AppRoutes'

export default function App(): React.JSX.Element {
  const appLoading = useAppSelector(state => state.loading.isLoading)

  useInitializeApp()

  return (
    <AppProviders>
      <TwakeBarHeader />
      <Box className="u-flex-auto u-ov-hidden">
        <Suspense fallback={<Loading />}>
          <WebSocketGate />
          <MailComposerProvider>
            <Router>
              <AppRoutes />
            </Router>
          </MailComposerProvider>
        </Suspense>
        {appLoading && <Loading />}
      </Box>
    </AppProviders>
  )
}
