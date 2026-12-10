import { useAppSelector } from '@common/app/hooks'
import { openMailComposer } from '@common/utils/mailSpaUrl'
import { createContext, useCallback, useContext } from 'react'

export interface MailComposer {
  /** Opens a new email to `to`: in Twake Mail's composer, or in a new tab. */
  composeMail: (to: string) => void
}

export const MailComposerContext = createContext<MailComposer | null>(null)

/** Outside a MailComposerProvider, the email opens in a new tab. */
export function useMailComposer(): MailComposer {
  const composer = useContext(MailComposerContext)
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const openInNewTab = useCallback(
    (to: string): void => {
      openMailComposer(to, { workplaceFqdn })
    },
    [workplaceFqdn]
  )
  return composer ?? { composeMail: openInNewTab }
}
