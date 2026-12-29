import { config } from '@common/config'
import {
  Box,
  Button,
  Fade,
  Paper,
  Stack,
  Typography
} from '@linagora/twake-mui'
import { useEffect, useRef } from 'react'
import { useAppSelector } from '@common/app/hooks'
import { Icon, Refresh, WarningCircle } from '@linagora/twake-icons'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'
import { useI18n } from 'twake-i18n'

interface ErrorProps {
  isCrashFallback?: boolean
  errorBoundaryMessage?: Error
  /** The page the retry button loads */
  retryPath?: string
}

export const Error: React.FC<ErrorProps> = ({
  isCrashFallback,
  errorBoundaryMessage,
  retryPath = '/'
}) => {
  const { t } = useI18n()
  const userError = useAppSelector(state => state.user.error)
  const initialError = useRef(userError)

  useDocumentTitle(t('error.title'))

  useEffect(() => {
    if (!initialError.current && !isCrashFallback) {
      window.location.replace('/')
    }
  }, [isCrashFallback])

  const errorMessage = userError
    ? t(userError)
    : isCrashFallback
      ? errorBoundaryMessage?.message
      : t('error.unknown')

  return (
    <Fade in timeout={500}>
      <Box
        sx={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          bgcolor: 'background.default',
          p: 3
        }}
      >
        <Paper
          elevation={3}
          sx={{
            borderRadius: 4,
            p: 6,
            textAlign: 'center',
            maxWidth: 420,
            width: '100%'
          }}
        >
          <Stack spacing={2} sx={{ alignItems: 'center' }}>
            <Box
              sx={{
                color: 'error.main',
                borderRadius: '50%',
                width: 72,
                height: 72,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Icon icon={WarningCircle} size={40} />
            </Box>

            <Typography variant="h5">{t('error.title')}</Typography>

            <Typography
              variant="body1"
              sx={{
                color: 'text.secondary',
                mb: 2,
                width: '100%',
                wordBreak: 'break-all'
              }}
            >
              {errorMessage}
            </Typography>

            <Button
              variant="contained"
              color="error"
              startIcon={<Icon icon={Refresh} />}
              onClick={() => (window.location.href = retryPath)}
              sx={{
                textTransform: 'none',
                fontWeight: 600,
                borderRadius: 2,
                px: 3,
                py: 1,
                boxShadow: 'none'
              }}
            >
              {t('error.retry')}
            </Button>

            {config.APP_VERSION && (
              <Typography variant="caption" color="text.secondary">
                {t('error.version', { version: config.APP_VERSION })}
              </Typography>
            )}
          </Stack>
        </Paper>
      </Box>
    </Fade>
  )
}
