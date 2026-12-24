import { Loading } from '@common/components/Loading/Loading'
import { config } from '@common/config'
import { useContactPageReader } from '@common/features/Contacts/hooks/useContactPageReader'
import {
  connectToTwakeSpace,
  type TwakeSpaceConnection
} from '@linagora/twake-embed'
import { Button, Stack, Typography } from '@linagora/twake-mui'
import { useCallback, useEffect, useRef } from 'react'
import { useI18n } from 'twake-i18n'
import { CallableContactList, type OnCall } from './CallableContactList'
import { createNameFinder } from './namesByNumber'
import { PHONE_EMBED_PATH } from './phoneEmbed'
import { usePhoneEmbedSession } from './usePhoneEmbedSession'

// twake-embed drops the whole message past it
const MAX_NAME_LENGTH = 256

/** The contacts Twake Phone shows in a frame: a click on call reaches Phone. */
export const PhoneEmbedPage: React.FC = () => {
  const { t } = useI18n()
  const { status, popupFailed, signIn } = usePhoneEmbedSession()
  const host = useRef<TwakeSpaceConnection | null>(null)
  const readPage = useContactPageReader()

  useEffect(() => {
    const connection = connectToTwakeSpace({
      embedPrefix: PHONE_EMBED_PATH,
      hostOrigins: config.PHONE_ORIGIN ? [config.PHONE_ORIGIN] : undefined
    })
    host.current = connection
    return (): void => {
      connection?.disconnect()
      host.current = null
    }
  }, [])

  useEffect(() => {
    if (status !== 'signed-in' || !readPage) return
    const findName = createNameFinder(readPage)
    return host.current?.onLookup(
      async number =>
        (await findName(number))?.slice(0, MAX_NAME_LENGTH) ?? null
    )
  }, [status, readPage])

  const handleCall = useCallback<OnCall>((name, numbers) => {
    host.current?.requestCall(name.slice(0, MAX_NAME_LENGTH), numbers)
  }, [])

  switch (status) {
    case 'signed-in':
      return <CallableContactList onCall={handleCall} />
    case 'pending':
      return <Loading />
    case 'login-required':
      return (
        <Stack spacing={1} className="u-flex-items-center u-p-1">
          <Typography>{t('contacts.phoneEmbed.signInHint')}</Typography>
          {popupFailed && (
            <Typography color="error" role="alert">
              {t('contacts.phoneEmbed.popupFailed')}
            </Typography>
          )}
          <Button onClick={signIn}>{t('contacts.phoneEmbed.signIn')}</Button>
        </Stack>
      )
    case 'failed':
      return (
        <Stack spacing={1} className="u-flex-items-center u-p-1" role="alert">
          <Typography color="error">{t('error.signIn')}</Typography>
          <Button variant="outlined" onClick={() => window.location.reload()}>
            {t('error.retry')}
          </Button>
        </Stack>
      )
  }
}
