import { config } from '@common/config'
import * as Sentry from '@sentry/react'
import { scrubBreadcrumb, scrubEvent } from './sentryScrub'

/**
 * Initializes Sentry if SENTRY_DSN is configured.
 *
 * Events carry the build version (the release tag or `sha-<8>`) written to
 * version.js by apps/private/Dockerfile, matching the Sentry release of the
 * uploaded source maps.
 *
 * Events and breadcrumbs go through sentryScrub first: they keep what failed
 * and where, never the user, book, contact, email address or file concerned.
 */
export function initSentry(): void {
  if (config.SENTRY_DSN) {
    Sentry.init({
      dsn: config.SENTRY_DSN,
      release: config.APP_VERSION,
      environment: config.SENTRY_ENVIRONMENT,
      integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })],
      beforeBreadcrumb: scrubBreadcrumb,
      beforeSend: scrubEvent
    })
  }
}
