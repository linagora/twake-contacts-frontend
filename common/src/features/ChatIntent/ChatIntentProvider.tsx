import { useAppSelector } from '@common/app/hooks'
import { config } from '@common/config'
import { resolveChatSpaUrl } from '@linagora/twake-utils'
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactElement,
  type ReactNode
} from 'react'
import { ChatDock } from './ChatDock'
import { expandChat, minimizeChat, openChat } from './chatDockState'
import type { DockedChat } from './types'
import { useChatIntentAvailability } from './useChatIntentAvailability'

function scrollToChat(container: HTMLDivElement | null, email: string): void {
  if (!container) return
  const panel = Array.from(container.children).find(
    child => child.getAttribute('data-chat-contact') === email
  )
  panel?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
}

export const ChatIntentContext = createContext<
  | ((
      email: string,
      fallbackUrl: string | null,
      conversationName?: string
    ) => void)
  | null
>(null)

export const ChatDockOpen = createContext(false)

/** The width the chat dock takes from the right edge of the window. */
export const ChatDockInset = createContext(0)

export function useChatIntent(
  email?: string,
  matrixId?: string,
  conversationName?: string
): (() => void) | undefined {
  const open = useContext(ChatIntentContext)
  const workplaceFqdn = useAppSelector(
    state => state.user.userData?.workplaceFqdn
  )
  const address = email?.trim().toLowerCase()
  if (open && address) {
    const target = matrixId || address
    const fallbackUrl = config.CHAT_SPA_URL
      ? resolveChatSpaUrl(config.CHAT_SPA_URL, {
          target,
          workplaceFqdn,
          workplaceFqdnFallback: config.WORKPLACE_FQDN_FALLBACK
        })
      : null
    return () => open(address, fallbackUrl, conversationName)
  }
}

/** Owns the docked chat panels when popovers or menus close. */
export function ChatIntentProvider({
  children
}: {
  children: ReactNode
}): ReactElement {
  const isAvailable = useChatIntentAvailability()
  const [chats, setChats] = useState<DockedChat[]>([])
  const [dockInset, setDockInset] = useState(0)
  const dockRef = useRef<HTMLDivElement>(null)
  const close = useCallback((email: string) => {
    setChats(current => current.filter(chat => chat.request.email !== email))
  }, [])
  const setMinimized = useCallback((email: string, isMinimized: boolean) => {
    setChats(current =>
      isMinimized ? minimizeChat(current, email) : expandChat(current, email)
    )
  }, [])
  const open = useCallback(
    (email: string, fallbackUrl: string | null, conversationName?: string) => {
      const address = email.trim().toLowerCase()
      scrollToChat(dockRef.current, address)
      setChats(current =>
        openChat(current, { email: address, fallbackUrl, conversationName })
      )
    },
    []
  )

  return (
    <ChatIntentContext.Provider value={isAvailable ? open : null}>
      <ChatDockOpen.Provider value={chats.length > 0}>
        <ChatDockInset.Provider value={chats.length > 0 ? dockInset : 0}>
          {children}
        </ChatDockInset.Provider>
      </ChatDockOpen.Provider>
      <ChatDock
        chats={chats}
        dockRef={dockRef}
        onInsetChange={setDockInset}
        setMinimized={setMinimized}
        close={close}
      />
    </ChatIntentContext.Provider>
  )
}
