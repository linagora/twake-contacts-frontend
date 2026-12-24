import { TwakeMuiThemeProvider } from '@linagora/twake-mui'
import { render } from '@testing-library/react'
import { PhoneEmbedBackground } from './PhoneEmbedBackground'

const TRANSPARENT = 'rgba(0, 0, 0, 0)'

const bodyBackground = (theme: string, background: React.ReactNode): string => {
  render(<TwakeMuiThemeProvider>{background}</TwakeMuiThemeProvider>)
  document.documentElement.setAttribute('data-theme', theme)
  return getComputedStyle(document.body).backgroundColor
}

describe('PhoneEmbedBackground', () => {
  afterEach(() => document.documentElement.removeAttribute('data-theme'))

  it.each(['light', 'contrast'])(
    'makes the page transparent in the %s theme',
    theme => {
      expect(bodyBackground(theme, null)).not.toBe(TRANSPARENT)
      expect(bodyBackground(theme, <PhoneEmbedBackground />)).toBe(TRANSPARENT)
    }
  )

  it('keeps the background of the dark theme', () => {
    expect(bodyBackground('dark', <PhoneEmbedBackground />)).not.toBe(
      TRANSPARENT
    )
  })
})
