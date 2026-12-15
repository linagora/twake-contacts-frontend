/**
 * @vitest-environment jsdom
 */
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import type { Sdk } from '@linagora/twake-sdk'
import { Intents } from 'cozy-interapp'
import { computeMailComposeOutcome, makeIntents } from './mailComposeIntent'

vi.mock('cozy-interapp', () => ({ Intents: vi.fn() }))
vi.mock('@common/utils/sdkSession')

describe('computeMailComposeOutcome', () => {
  it('reads what Twake Mail answers', () => {
    expect(computeMailComposeOutcome({ status: 'sent' })).toBe('sent')
    expect(computeMailComposeOutcome({ status: 'draft', draftId: 'd1' })).toBe(
      'draft'
    )
  })

  it('takes anything else as left', () => {
    expect(computeMailComposeOutcome(null)).toBe('cancelled')
    expect(computeMailComposeOutcome({ status: 'other' })).toBe('cancelled')
    expect(computeMailComposeOutcome('sent')).toBe('cancelled')
  })
})

describe('makeIntents', () => {
  it('signs in, then sends the requests of cozy-interapp through the SDK', async () => {
    const fetchJSON = vi.fn().mockResolvedValue({ data: {} })
    vi.mocked(ensureSdkSignedIn).mockResolvedValue({
      fetchJSON
    } as unknown as Sdk)
    makeIntents('https://me.twake.app', 'id-token')
    const options = vi.mocked(Intents).mock.calls[0][0]
    expect(ensureSdkSignedIn).not.toHaveBeenCalled()

    await options.fetch?.('POST', 'intents', {
      data: { type: 'io.cozy.intents' }
    })
    expect(ensureSdkSignedIn).toHaveBeenCalledWith(
      'https://me.twake.app',
      'id-token'
    )
    expect(fetchJSON).toHaveBeenCalledWith('/intents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: { type: 'io.cozy.intents' } })
    })

    await options.fetch?.('GET', '/intents/i1')
    expect(fetchJSON).toHaveBeenLastCalledWith('/intents/i1', {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: undefined
    })
  })

  it('frames no service when the intent stops during the sign-in', async () => {
    const actual =
      await vi.importActual<typeof import('cozy-interapp')>('cozy-interapp')
    vi.mocked(Intents).mockImplementationOnce(function (options) {
      return new actual.Intents(options)
    })
    let signIn!: (sdk: Sdk) => void
    vi.mocked(ensureSdkSignedIn).mockReturnValue(
      new Promise(resolve => {
        signIn = resolve
      })
    )
    const container = document.createElement('div')
    const started = makeIntents('https://me.twake.app', 'id-token')
      .create('CREATE', 'io.cozy.mails', { to: ['alice@example.com'] })
      .start(container)

    started.stop()
    signIn({
      fetchJSON: vi.fn().mockResolvedValue({
        data: {
          id: 'i1',
          attributes: {
            services: [{ slug: 'mailng', href: 'https://mail.me.twake.app/' }]
          }
        }
      })
    } as unknown as Sdk)
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(container.querySelector('iframe')).toBe(null)
  })
})
