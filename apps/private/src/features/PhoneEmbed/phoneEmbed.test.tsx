import { setupStore } from '@common/app/store'
import { selectTheme } from '@common/features/Settings/themeSelectors'
import { aStoreState } from '@common/test/builders'
import { isPhoneEmbed, readHostTheme, renewSession } from './phoneEmbed'

describe('isPhoneEmbed', () => {
  const parent = window.parent
  const setParent = (value: unknown): void => {
    Object.defineProperty(window, 'parent', { value, configurable: true })
  }

  afterEach(() => {
    setParent(parent)
    window.history.replaceState(null, '', '/')
  })

  it.each([
    ['/embed/phone', true, true],
    ['/embed/phone/', true, true],
    ['/embed/phone', false, false],
    ['/contacts', true, false]
  ])('%s, framed: %s, is the embed: %s', (path, framed, expected) => {
    window.history.replaceState(null, '', path)
    setParent(framed ? {} : window)
    expect(isPhoneEmbed()).toBe(expected)
  })
})

describe('readHostTheme', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it.each([
    ['?theme=dark', undefined, 'dark'],
    ['?theme=auto', undefined, 'auto'],
    ['?theme=dark', 'light', 'light'],
    ['?theme=pink', undefined, 'light'],
    ['', undefined, 'light']
  ])('%s, shared theme %s: the page is %s', (search, theme, expected) => {
    window.history.replaceState(null, '', `/embed/phone${search}`)
    const store = setupStore(
      aStoreState({
        user: {
          coreConfig: { language: null, datetime: { timeZone: null }, theme }
        }
      })
    )
    readHostTheme(store)
    expect(selectTheme(store.getState())).toBe(expected)
  })
})

describe('renewSession', () => {
  it('shows an error when the token of a new session is refused', () => {
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    const store = setupStore()
    renewSession(store)
    expect(store.getState().user.error).toBe('error.signIn')
  })
})
