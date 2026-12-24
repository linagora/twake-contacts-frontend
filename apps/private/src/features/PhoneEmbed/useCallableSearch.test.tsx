import { setupStore } from '@common/app/store'
import { classifyAddressBook } from '@common/features/Contacts/addressBookModel'
import {
  DEFAULT_CONTACT_SORT,
  SEARCH_LIMIT
} from '@common/features/Contacts/constants'
import type { UserState } from '@common/features/User/UserSlice'
import { api } from '@common/utils/apiUtils'
import { renderHook, waitFor } from '@testing-library/react'
import { Provider } from 'react-redux'
import { useCallableSearch } from './useCallableSearch'

vi.mock('@common/utils/apiUtils', () => ({
  api: Object.assign(vi.fn(), {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn()
  })
}))

const item = (id: string, phone?: string): unknown => ({
  _links: { self: { href: `/addressbooks/me/contacts/${id}.vcf` } },
  data: [
    'vcard',
    [
      ['fn', {}, 'text', id],
      ...(phone ? [['tel', {}, 'uri', `tel:${phone}`]] : [])
    ]
  ]
})
const unreadable = { _links: { self: { href: 12 } }, data: ['vcard', []] }

const answer = (items: unknown[]): never =>
  ({
    json: () => Promise.resolve({ _embedded: { 'dav:item': items } })
  }) as never

const renderSearch = (query: string): { current: { results: unknown } } => {
  const contacts = {
    ...classifyAddressBook(
      {
        id: 'contacts',
        userId: 'me',
        name: 'contacts',
        contactsCount: 0,
        acl: [],
        canWrite: true
      },
      'me'
    ),
    contacts: []
  }
  const store = setupStore({
    user: { userData: { openpaasId: 'me' } } as UserState,
    contacts: {
      addressBooks: { contacts },
      listings: {},
      sort: DEFAULT_CONTACT_SORT,
      loading: false,
      error: null
    }
  })
  return renderHook(() => useCallableSearch(query), {
    wrapper: ({ children }) => <Provider store={store}>{children}</Provider>
  }).result
}

describe('useCallableSearch', () => {
  it('reads the next matches after a full page with a card it cannot read', async () => {
    const nobodies = Array.from({ length: SEARCH_LIMIT - 1 }, (_, i) =>
      item(`nobody${i}`)
    )
    vi.mocked(api.post)
      .mockReturnValueOnce(answer([...nobodies, unreadable]))
      .mockReturnValueOnce(answer([item('Carol', '+33199000104')]))

    const search = renderSearch('o')

    await waitFor(() =>
      expect(search.current.results).toMatchObject([
        { contact: { displayName: 'Carol' } }
      ])
    )
    expect(api.post).toHaveBeenCalledTimes(2)
  })
})
