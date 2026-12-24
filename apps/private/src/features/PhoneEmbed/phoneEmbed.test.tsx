import { setupStore } from '@common/app/store'
import { isPhoneEmbed, renewSession } from './phoneEmbed'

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

describe('renewSession', () => {
  it('shows an error when the token of a new session is refused', () => {
    vi.spyOn(performance, 'now').mockReturnValue(1000)
    const store = setupStore()
    renewSession(store)
    expect(store.getState().user.error).toBe('error.signIn')
  })
})
