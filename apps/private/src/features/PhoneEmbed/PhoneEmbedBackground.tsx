import { GlobalStyles } from '@linagora/twake-mui'

/**
 * Lets the panel of Twake Phone show through the page. The dark theme keeps
 * its background: its light text cannot be read on Phone, which is light.
 */
export const PhoneEmbedBackground: React.FC = () => (
  <GlobalStyles
    styles={{
      'html:not([data-theme="dark"]) body': { backgroundColor: 'transparent' }
    }}
  />
)
