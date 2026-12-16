import { setupStore } from '@common/app/store'
import { config } from '@common/config'
import type { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { ensureSdkSignedIn } from '@common/utils/sdkSession'
import { createSdk, type Sdk } from '@linagora/twake-sdk'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { ContactQuickActions } from './ContactQuickActions'
import { CalendarEventIntentProvider } from './CalendarEventIntent'
import type { Contact } from '@common/features/Contacts/contactsTypes'

vi.mock('@common/utils/sdkSession')
vi.mock('@common/config', async importOriginal => {
  const actual = await importOriginal<typeof import('@common/config')>()
  return {
    ...actual,
    config: {
      ...actual.config,
      get CALENDAR_SPA_URL() {
        return 'https://calendar.{workplaceFqdn}'
      }
    }
  }
})

const serviceUrl = 'https://calendar.example.com/intents/event'
const attendee = 'alice@example.com'
const fetchJSON = vi.fn<Sdk['stackClient']['fetchJSON']>()

function clickCreateEvent(workplaceFqdn = 'example.com'): void {
  const store = setupStore({
    user: {
      userData: { email: 'user@example.com', workplaceFqdn },
      tokens: { id_token: 'id-token' }
    } as UserState
  })

  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => en} lang="en">
          <CalendarEventIntentProvider>
            <ContactQuickActions
              contact={{ emails: [{ value: attendee }] } as Contact}
            />
          </CalendarEventIntentProvider>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )

  fireEvent.click(screen.getByRole('button', { name: 'Create event' }))
}

describe('Calendar event intent', () => {
  beforeEach(() => {
    vi.mocked(ensureSdkSignedIn).mockReset()
    fetchJSON.mockReset()
    const sdk = createSdk({ platformURL: 'https://example.com' })
    vi.spyOn(sdk.stackClient, 'fetchJSON').mockImplementation(fetchJSON)
    vi.mocked(ensureSdkSignedIn).mockResolvedValue(sdk)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each(['done', 'cancel'])(
    'sends the contact email and closes on %s',
    async action => {
      fetchJSON.mockResolvedValue({
        data: {
          id: 'event',
          attributes: {
            client: window.location.origin,
            services: [{ href: serviceUrl }]
          }
        }
      })

      clickCreateEvent()

      const title = en.contacts.calendarEvent.heading
      const loadingDialog = screen.getByRole('dialog', { name: title })
      expect(loadingDialog).toBeVisible()
      expect(screen.getByRole('status')).toHaveTextContent(
        en.contacts.calendarEvent.loading
      )
      const skeletonTitle = screen.getByText(en.contacts.calendarEvent.title)
      expect(skeletonTitle).toBeVisible()
      expect(
        screen.queryByRole('heading', { name: title })
      ).not.toBeInTheDocument()
      const iframe = await screen.findByTitle<HTMLIFrameElement>(title)
      expect(iframe).toHaveAttribute('src', serviceUrl)
      expect(ensureSdkSignedIn).toHaveBeenCalledWith(
        'https://example.com',
        'id-token'
      )
      const request = fetchJSON.mock.calls[0]
      expect(request?.slice(0, 3)).toEqual([
        'POST',
        '/intents?force_session_id=true',
        {
          data: {
            type: 'io.cozy.intents',
            attributes: {
              action: 'CREATE',
              type: 'io.cozy.calendar.events',
              permissions: ['GET']
            }
          }
        }
      ])
      expect(request?.[3]?.signal).toBeInstanceOf(AbortSignal)
      const service = iframe.contentWindow
      if (!service) throw new Error('Calendar iframe did not mount')
      const receiveData = vi.spyOn(service, 'postMessage')
      const reply = (
        message: string,
        payload?: Record<string, unknown>
      ): void => {
        fireEvent(
          window,
          new MessageEvent('message', {
            source: service,
            origin: new URL(serviceUrl).origin,
            data: { type: `intent-event:${message}`, ...payload }
          })
        )
      }
      fireEvent.load(iframe)
      expect(skeletonTitle).not.toBeInTheDocument()
      expect(screen.queryByRole('status')).not.toBeInTheDocument()
      reply('ready')
      const initialHeight = Number(iframe.height)
      const initialWidth = Number(iframe.width)
      expect(initialHeight).toBeGreaterThan(160)
      reply('resize', { dimensions: { height: 160 } })
      expect(Number(iframe.height)).toBe(initialHeight)
      reply('resize', { dimensions: { width: 10_000, height: 10_000 } })
      expect(Number(iframe.height)).toBeLessThanOrEqual(window.innerHeight)
      expect(Number(iframe.width)).toBeGreaterThan(initialWidth)
      expect(Number(iframe.width)).toBeLessThanOrEqual(window.innerWidth)
      expect(receiveData).toHaveBeenCalledWith(
        { attendees: [attendee] },
        'https://calendar.example.com'
      )
      reply('hideCross')
      const dialog = screen.getByRole('dialog', { name: title })
      expect(dialog).toBeVisible()
      expect(dialog).toHaveClass('u-bg-transparent', 'MuiPaper-elevation0')
      expect(iframe.parentElement?.parentElement).toBe(dialog)

      if (action === 'done') {
        const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)

        reply('done', { document: { uid: 'evt-42' } })

        await waitFor(() =>
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        )
        const alert = await screen.findByRole('alert')
        expect(alert).toHaveTextContent(en.contacts.menu.createEventSuccess)
        fireEvent.click(
          screen.getByRole('button', { name: en.contacts.menu.openEvent })
        )
        expect(openSpy).toHaveBeenCalledWith(
          'https://calendar.example.com/events/evt-42',
          '_blank',
          'noopener,noreferrer'
        )
      } else {
        reply('cancel')

        await waitFor(() =>
          expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        )
        expect(screen.queryByRole('alert')).not.toBeInTheDocument()
      }
    }
  )

  it('explains when Contacts has no workplace address', async () => {
    clickCreateEvent('')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventWorkplaceUnavailable
    )
    expect(ensureSdkSignedIn).not.toHaveBeenCalled()
  })

  it('explains when the workplace names a different Contacts origin', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    fetchJSON.mockResolvedValue({
      data: {
        id: 'event',
        attributes: {
          client: 'https://contacts.example.com',
          services: [{ href: serviceUrl }]
        }
      }
    })

    clickCreateEvent()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventOriginMismatch
    )
    expect(
      screen.queryByTitle(en.contacts.calendarEvent.heading)
    ).not.toBeInTheDocument()
    expect(logError.mock.calls[0]?.[1]).toEqual({
      contactsOrigin: window.location.origin,
      registeredOrigin: 'https://contacts.example.com'
    })
  })

  it('shows an error if Calendar cannot be opened', async () => {
    fetchJSON.mockRejectedValue(new Error('Intent unavailable'))

    clickCreateEvent()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventFailed
    )
    const fallback = screen.getByRole('link', {
      name: en.contacts.calendarEvent.openInNewTab
    })
    expect(fallback).toHaveAttribute(
      'href',
      'https://calendar.example.com/newEvent?attendee=alice%40example.com'
    )
    expect(fallback).toHaveAttribute('target', '_blank')
    expect(fallback).toHaveAttribute('rel', 'noopener noreferrer')
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('omits the new-tab fallback when no Calendar URL is configured', async () => {
    vi.spyOn(config, 'CALENDAR_SPA_URL', 'get').mockReturnValue(undefined)
    clickCreateEvent('')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventWorkplaceUnavailable
    )
    expect(
      screen.queryByRole('link', {
        name: en.contacts.calendarEvent.openInNewTab
      })
    ).not.toBeInTheDocument()
  })
})
