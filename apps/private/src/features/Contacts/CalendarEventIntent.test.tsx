import { setupStore } from '@common/app/store'
import { config } from '@common/config'
import type { UserState } from '@common/features/User/UserSlice'
import en from '@common/locales/en.json'
import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import I18n from 'twake-i18n'
import { ContactQuickActions } from './ContactQuickActions'
import { CalendarEventIntentProvider } from './CalendarEventIntent'
import type { Contact } from '@common/features/Contacts/contactsTypes'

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
const title = en.contacts.calendarEvent.heading
const exchange = {
  access_token: 'access-token',
  refresh_token: 'refresh-token',
  client_id: 'contacts',
  client_secret: 'test-secret'
}
const intentDocument = {
  data: {
    id: 'event',
    attributes: {
      client: window.location.origin,
      services: [{ href: serviceUrl }]
    }
  }
}
const workplaceFetch =
  vi.fn<(url: URL, init?: RequestInit) => Promise<Response>>()
function requestBody(init?: RequestInit): unknown {
  if (typeof init?.body !== 'string') throw new Error('Expected a JSON body')
  return JSON.parse(init.body)
}
const clickCreate = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Create event' }))
}
const clickClose = (): void => {
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
}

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
              addressBookId="contacts"
            />
          </CalendarEventIntentProvider>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )

  clickCreate()
}

function expectWorkplaceRequests(): void {
  const [tokenRequest, intentRequest] = workplaceFetch.mock.calls
  expect(tokenRequest?.[0].href).toBe('https://example.com/auth/token_exchange')
  expect(requestBody(tokenRequest?.[1])).toMatchObject({
    id_token: 'id-token'
  })
  expect(intentRequest?.[0].href).toBe(
    'https://example.com/intents?force_session_id=true'
  )
  expect(intentRequest?.[1]?.method).toBe('POST')
  expect(requestBody(intentRequest?.[1])).toEqual({
    data: {
      type: 'io.cozy.intents',
      attributes: {
        action: 'CREATE',
        type: 'io.cozy.calendar.events',
        permissions: ['GET']
      }
    }
  })
  expect(intentRequest?.[1]?.signal).toBeInstanceOf(AbortSignal)
}

type CalendarReply = (
  message: string,
  payload?: Record<string, unknown>
) => void

function calendarFrame(iframe: HTMLIFrameElement): {
  service: Window
  reply: CalendarReply
} {
  const service = iframe.contentWindow
  if (!service) throw new Error('Calendar iframe did not mount')

  return {
    service,
    reply: (message, payload) => {
      fireEvent(
        window,
        new MessageEvent('message', {
          source: service,
          origin: new URL(serviceUrl).origin,
          data: { type: `intent-event:${message}`, ...payload }
        })
      )
    }
  }
}

async function openCalendarForm(): Promise<CalendarReply> {
  clickCreateEvent()
  const iframe = await screen.findByTitle<HTMLIFrameElement>(title)
  const { reply } = calendarFrame(iframe)
  fireEvent.load(iframe)
  reply('ready')
  reply('readyToUse')
  return reply
}

describe('Calendar event intent', () => {
  beforeEach(() => {
    workplaceFetch.mockReset()
    workplaceFetch.mockImplementation((url, init) => {
      if (init?.signal?.aborted) {
        return Promise.reject(new DOMException('Request aborted', 'AbortError'))
      }
      if (url.pathname === '/auth/token_exchange') {
        return Promise.resolve(Response.json(exchange))
      }
      if (url.pathname === '/intents') {
        return Promise.resolve(Response.json(intentDocument))
      }
      return Promise.reject(
        new Error(`Unexpected workplace request: ${url.pathname}`)
      )
    })
    vi.stubGlobal('fetch', workplaceFetch)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('creates a workplace intent for the contact and waits for the Calendar form', async () => {
    clickCreateEvent()

    expect(screen.getByRole('dialog', { name: title })).toBeVisible()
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
    expectWorkplaceRequests()
    const { service, reply } = calendarFrame(iframe)
    const receiveData = vi.spyOn(service, 'postMessage')

    fireEvent.load(iframe)
    reply('ready')
    expect(skeletonTitle).toBeVisible()
    expect(iframe.parentElement).toHaveAttribute('inert')
    expect(receiveData).toHaveBeenCalledWith(
      { attendees: [attendee] },
      'https://calendar.example.com'
    )

    reply('readyToUse')
    expect(skeletonTitle).not.toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()

    const initialHeight = Number(iframe.height)
    const initialWidth = Number(iframe.width)
    expect(initialHeight).toBeGreaterThan(160)
    reply('resize', { dimensions: { height: 160 } })
    expect(Number(iframe.height)).toBe(initialHeight)
    reply('resize', { dimensions: { width: 10_000, height: 10_000 } })
    expect(Number(iframe.height)).toBeLessThanOrEqual(window.innerHeight)
    expect(Number(iframe.width)).toBeGreaterThan(initialWidth)
    expect(Number(iframe.width)).toBeLessThanOrEqual(window.innerWidth)
    reply('hideCross')
    const dialog = screen.getByRole('dialog', { name: title })
    expect(dialog).toBeVisible()
    expect(dialog).toHaveClass('u-bg-transparent', 'MuiPaper-elevation0')
    expect(iframe.parentElement?.parentElement).toBe(dialog)
  })

  it('closes on save and offers a link to the created event', async () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null)
    const reply = await openCalendarForm()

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
  })

  it('closes on cancel without showing a result', async () => {
    const reply = await openCalendarForm()

    reply('cancel')

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('explains when Contacts has no workplace address', async () => {
    clickCreateEvent('')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventWorkplaceUnavailable
    )
    expect(workplaceFetch).not.toHaveBeenCalled()
  })

  it('explains when the workplace names a different Contacts origin', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    workplaceFetch
      .mockResolvedValueOnce(Response.json(exchange))
      .mockResolvedValueOnce(
        Response.json({
          data: {
            ...intentDocument.data,
            attributes: {
              ...intentDocument.data.attributes,
              client: 'https://contacts.example.com'
            }
          }
        })
      )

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
    workplaceFetch
      .mockResolvedValueOnce(Response.json(exchange))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))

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
    clickClose()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })

  it('times out a stalled token exchange without creating an intent', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const pendingExchange = Promise.withResolvers<Response>()
    workplaceFetch.mockReturnValueOnce(pendingExchange.promise)

    clickCreateEvent()
    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(screen.getByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventWorkplaceUnavailable
    )

    pendingExchange.resolve(Response.json(exchange))
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(workplaceFetch).toHaveBeenCalledTimes(1)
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

  it('times out a stalled 401 refresh and opens with a fresh exchange on retry', async () => {
    vi.useFakeTimers()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const pendingRefresh = Promise.withResolvers<Response>()
    workplaceFetch
      .mockResolvedValueOnce(Response.json(exchange))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockReturnValueOnce(pendingRefresh.promise)

    clickCreateEvent()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(workplaceFetch.mock.calls[2]?.[0].href).toBe(
      'https://example.com/auth/access_token'
    )

    await act(() => vi.advanceTimersByTimeAsync(29_999))
    expect(screen.getByRole('status')).toBeInTheDocument()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(screen.getByRole('alert')).toHaveTextContent(
      en.contacts.menu.createEventFailed
    )

    clickClose()
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    clickCreate()
    await act(() => vi.advanceTimersByTimeAsync(0))
    const iframe = screen.getByTitle(en.contacts.calendarEvent.heading)
    expect(iframe).toHaveAttribute('src', serviceUrl)
    expect(workplaceFetch.mock.calls[3]?.[0].href).toBe(
      'https://example.com/auth/token_exchange'
    )
    expect(workplaceFetch.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)

    pendingRefresh.resolve(Response.json(exchange))
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(iframe).toBeInTheDocument()
  })

  it('offers the fallback when the frame handshakes but never shows its form', async () => {
    vi.useFakeTimers()
    clickCreateEvent()
    await act(() => vi.advanceTimersByTimeAsync(0))

    const iframe = screen.getByTitle<HTMLIFrameElement>(
      en.contacts.calendarEvent.heading
    )
    fireEvent.load(iframe)
    calendarFrame(iframe).reply('ready')

    await act(() => vi.advanceTimersByTimeAsync(30_000))
    expect(iframe).not.toBeInTheDocument()
    expect(
      screen.getByRole('link', {
        name: en.contacts.calendarEvent.openInNewTab
      })
    ).toBeVisible()
  })
})
