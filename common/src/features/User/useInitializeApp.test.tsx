import { renderHook, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { setupStore } from '@common/app/store'
import { setAppLoading } from '@common/app/loadingSlice'
import { getAccessToken, startLogin } from '@linagora/twake-oidc'
import { useInitializeApp } from './useInitializeApp'

vi.mock('@linagora/twake-oidc', () => ({
  getAccessToken: vi.fn(),
  startLogin: vi.fn()
}))

const renderWithStore = (
  store: ReturnType<typeof setupStore>
): ReturnType<typeof renderHook> =>
  renderHook(() => useInitializeApp(), {
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>
  })

describe('useInitializeApp', () => {
  beforeEach(() => {
    vi.mocked(getAccessToken).mockReturnValue(undefined)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('starts the sign-in at load', async () => {
    vi.mocked(startLogin).mockResolvedValue()
    const store = setupStore()

    renderWithStore(store)

    await waitFor(() => expect(startLogin).toHaveBeenCalledTimes(1))
    expect(store.getState().user.error).toBeNull()
  })

  it('shows the sign-in error when the sign-in cannot start', async () => {
    vi.mocked(startLogin).mockRejectedValue(new TypeError('Failed to fetch'))
    const store = setupStore()
    store.dispatch(setAppLoading(true))

    renderWithStore(store)

    await waitFor(() =>
      expect(store.getState().user.error).toBe('error.signIn')
    )
    expect(store.getState().loading.isLoading).toBe(false)
  })
})
