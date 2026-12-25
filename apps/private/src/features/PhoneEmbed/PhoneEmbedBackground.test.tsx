import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { render } from '@testing-library/react'
import { PhoneEmbedBackground } from './PhoneEmbedBackground'

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

const show = (theme: string, background: React.ReactNode): void => {
  render(<TwakeMuiThemeProvider>{background}</TwakeMuiThemeProvider>)
  document.documentElement.setAttribute('data-theme', theme)
}
const bodyBackground = (): string =>
  getComputedStyle(document.body).backgroundColor

describe('PhoneEmbedBackground', () => {
  afterEach(() => document.documentElement.removeAttribute('data-theme'))

  it.each([
    ['light', 'light'],
    ['contrast', 'light'],
    ['dark', 'dark']
  ])(
    'makes the page transparent in the %s theme, with the %s color scheme',
    (theme, scheme) => {
      show(theme, null)
      expect(bodyBackground()).not.toBe(TRANSPARENT)
      show(theme, <PhoneEmbedBackground />)
      expect(bodyBackground()).toBe(TRANSPARENT)
      expect(getComputedStyle(document.documentElement).colorScheme).toBe(
        scheme
      )
    }
  )
})
