import * as Sentry from '@sentry/react'
import { describe, expect, it, vi } from 'vitest'
import { initSentry } from './sentry'
import { scrubBreadcrumb, scrubEvent } from './sentryScrub'

vi.mock('@common/config', () => ({
  config: { SENTRY_DSN: 'https://key@sentry.example.com/1' }
}))

vi.mock('@sentry/react', async importOriginal => ({
  ...(await importOriginal<typeof import('@sentry/react')>()),
  init: vi.fn()
}))

describe('initSentry', () => {
  it('scrubs the events and breadcrumbs before they are sent', () => {
    initSentry()

    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        beforeBreadcrumb: scrubBreadcrumb,
        beforeSend: scrubEvent
      })
    )
  })
})
