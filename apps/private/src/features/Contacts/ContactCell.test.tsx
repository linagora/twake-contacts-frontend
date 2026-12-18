import { act, fireEvent, render, screen } from '@testing-library/react'
import { Provider } from 'react-redux'
import {
  TwakeMuiThemeProvider,
  VirtualizedTableColumn,
  VirtualizedTableRow
} from '@linagora/twake-mui'
import I18n from 'twake-i18n'
import { setupStore } from '@common/app/store'
import { UserState } from '@common/features/User/UserSlice'
import deLocale from '@common/locales/de.json'
import enLocale from '@common/locales/en.json'
import esLocale from '@common/locales/es.json'
import frLocale from '@common/locales/fr.json'
import itLocale from '@common/locales/it.json'
import ruLocale from '@common/locales/ru.json'
import viLocale from '@common/locales/vi.json'
import { ChatIntentContext } from '@common/features/ChatIntent/ChatIntentProvider'
import { ContactCell } from './ContactCell'

const createCalendarEvent = vi.hoisted(() => vi.fn())
vi.mock('./CalendarEventIntent', () => ({
  useCreateCalendarEvent: () => createCalendarEvent
}))

const mockConfig = vi.hoisted((): Record<string, unknown> => ({}))
vi.mock('@common/config', async importOriginal => {
  const actual = await importOriginal<typeof import('@common/config')>()
  return { ...actual, config: Object.assign(mockConfig, actual.config) }
})

const locales = {
  de: deLocale,
  en: enLocale,
  es: esLocale,
  fr: frLocale,
  it: itLocale,
  ru: ruLocale,
  vi: viLocale
}

const row = {
  addressBookId: 'ab1',
  contact: {
    id: 'c1',
    displayName: 'Anna Default',
    emails: [{ type: null, value: 'anna@example.com' }]
  }
} as unknown as VirtualizedTableRow

const column = { id: 'contact.displayName' } as VirtualizedTableColumn

const renderCell = (
  lang: keyof typeof locales,
  openChat: React.ContextType<typeof ChatIntentContext> = null
): void => {
  const store = setupStore({
    user: { userData: { openpaasId: 'u1' } } as UserState
  })
  render(
    <Provider store={store}>
      <TwakeMuiThemeProvider>
        <I18n dictRequire={() => locales[lang]} lang={lang}>
          <ChatIntentContext.Provider value={openChat}>
            <ContactCell row={row} column={column} />
          </ChatIntentContext.Provider>
        </I18n>
      </TwakeMuiThemeProvider>
    </Provider>
  )
}

describe('ContactCell', () => {
  beforeEach(() => {
    mockConfig.MAIL_SPA_URL = 'https://mail.example.com'
  })

  afterEach(() => {
    delete mockConfig.MAIL_SPA_URL
  })

  it.each(Object.keys(locales) as (keyof typeof locales)[])(
    'labels the popover email action like the row menu in %s',
    lang => {
      renderCell(lang)

      fireEvent.click(screen.getByText('Anna Default'))

      expect(
        screen.getByRole('link', { name: locales[lang].contacts.menu.sendMail })
      ).toBeInTheDocument()
    }
  )

  describe('calendar and chat actions', () => {
    const rowWithChat = {
      addressBookId: 'ab1',
      contact: {
        id: 'c1',
        displayName: 'Anna Default',
        emails: [{ type: null, value: 'anna@example.com' }],
        socialProfiles: [{ type: 'matrix', value: 'anna' }]
      }
    } as unknown as VirtualizedTableRow

    const renderChatCell = (lang: keyof typeof locales): void => {
      const store = setupStore({
        user: { userData: { openpaasId: 'u1' } } as UserState
      })
      render(
        <Provider store={store}>
          <TwakeMuiThemeProvider>
            <I18n dictRequire={() => locales[lang]} lang={lang}>
              <ContactCell row={rowWithChat} column={column} />
            </I18n>
          </TwakeMuiThemeProvider>
        </Provider>
      )
    }

    beforeEach(() => {
      mockConfig.CHAT_SPA_URL = 'https://chat.example.com'
    })

    afterEach(() => {
      delete mockConfig.CHAT_SPA_URL
    })

    it.each(Object.keys(locales) as (keyof typeof locales)[])(
      'labels the popover calendar and chat actions like the row menu in %s',
      lang => {
        renderChatCell(lang)

        fireEvent.click(screen.getByText('Anna Default'))

        expect(
          screen.getByRole('button', {
            name: locales[lang].contacts.menu.createEvent
          })
        ).toBeInTheDocument()
        expect(
          screen.getByRole('link', {
            name: locales[lang].contacts.menu.openChat
          })
        ).toBeInTheDocument()
      }
    )

    it('opens the calendar intent with the contact email', () => {
      renderChatCell('en')
      fireEvent.click(screen.getByText('Anna Default'))
      fireEvent.click(
        screen.getByRole('button', { name: enLocale.contacts.menu.createEvent })
      )
      expect(createCalendarEvent).toHaveBeenCalledWith('anna@example.com')
    })

    it.each([
      ['calendar', 'button', enLocale.contacts.menu.createEvent],
      ['chat', 'link', enLocale.contacts.menu.openChat]
    ])('shows a single tooltip on the %s action', async (_, role, label) => {
      renderChatCell('en')
      fireEvent.click(screen.getByText('Anna Default'))

      fireEvent.mouseOver(screen.getByRole(role, { name: label }))

      expect(await screen.findByRole('tooltip')).toHaveTextContent(label)
      expect(screen.getAllByRole('tooltip')).toHaveLength(1)
    })
  })

  describe('name popover', () => {
    const sendMailLink = (): HTMLElement | null =>
      screen.queryByRole('link', { name: enLocale.contacts.menu.sendMail })

    const hoverName = (): void => {
      fireEvent.mouseEnter(screen.getByText('Anna Default'))
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    }

    const pressEscape = (): void => {
      fireEvent.keyDown(screen.getByRole('presentation'), { key: 'Escape' })
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    }

    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('does not reopen after Escape while the pointer is still on the name', () => {
      renderCell('en')
      hoverName()
      expect(sendMailLink()).toBeInTheDocument()

      pressEscape()
      hoverName()

      expect(sendMailLink()).not.toBeInTheDocument()
    })

    it('opens again on hover once the pointer has left the name', () => {
      renderCell('en')
      hoverName()
      pressEscape()

      fireEvent.mouseMove(document.body)
      hoverName()

      expect(sendMailLink()).toBeInTheDocument()
    })

    it('stays closed while the pointer moves over the name after Escape', () => {
      renderCell('en')
      hoverName()
      pressEscape()

      fireEvent.mouseMove(screen.getByText('Anna Default'))
      hoverName()

      expect(sendMailLink()).not.toBeInTheDocument()
    })

    const nameButton = (): HTMLElement =>
      screen.getByRole('button', { name: /Anna Default/ })

    const openWithKeyboard = (): void => {
      nameButton().focus()
      fireEvent.keyDown(nameButton(), { key: 'Enter' })
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    }

    it('gives the focus back to the name after Escape', () => {
      renderCell('en')
      openWithKeyboard()
      expect(sendMailLink()).toBeInTheDocument()

      pressEscape()

      expect(sendMailLink()).not.toBeInTheDocument()
      expect(nameButton()).toHaveFocus()
    })

    it('gives the focus back to the name after its close button', () => {
      renderCell('en')
      openWithKeyboard()

      fireEvent.click(screen.getByRole('button', { name: 'Close' }))
      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(sendMailLink()).not.toBeInTheDocument()
      expect(nameButton()).toHaveFocus()
    })

    it('gives the focus back to the name after opening the chat from the keyboard', () => {
      const openChat = vi.fn()
      renderCell('en', openChat)
      openWithKeyboard()
      const chat = screen.getByRole('button', {
        name: enLocale.contacts.menu.openChat
      })

      chat.focus()
      fireEvent.click(chat)
      act(() => {
        vi.advanceTimersByTime(1000)
      })

      expect(openChat).toHaveBeenCalled()
      expect(sendMailLink()).not.toBeInTheDocument()
      expect(nameButton()).toHaveFocus()
    })

    it('does not move the focus to the name after a hover opening', () => {
      renderCell('en')
      hoverName()

      pressEscape()

      expect(nameButton()).not.toHaveFocus()
    })
  })
})
