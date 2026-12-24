import { GlobalStyles } from '@linagora/twake-mui'

/**
 * Lets the panel of Twake Phone show through the page. The browser does it
 * only when both have the same `color-scheme`, else it paints a background.
 */
export const PhoneEmbedBackground: React.FC = () => (
  <GlobalStyles
    styles={{
      ':root': { colorScheme: 'light' },
      '[data-theme="dark"]': { colorScheme: 'dark' },
      'html body': { backgroundColor: 'transparent' }
    }}
  />
)
