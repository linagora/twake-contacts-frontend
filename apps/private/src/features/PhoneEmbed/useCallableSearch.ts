import { useAppSelector } from '@common/app/hooks'
import { SEARCH_LIMIT } from '@common/features/Contacts/constants'
import { useContactPageSearch } from '@common/features/Contacts/hooks/useContactPageSearch'
import { useEffect, useEffectEvent, useState } from 'react'
import { toCallable, type CallableContact } from './useCallableContacts'

const DEBOUNCE_MS = 300
const WANTED_RESULTS = 30
// The server reads every match before the offset again
const MAX_PAGES = 10

type SearchPage = ReturnType<typeof useContactPageSearch>

/** The server finds every contact: pages are read until enough can be called. */
async function searchCallable(
  searchPage: SearchPage,
  search: string,
  signal: AbortSignal
): Promise<CallableContact[]> {
  const results: CallableContact[] = []
  for (let page = 0; page < MAX_PAGES; page++) {
    const { entries, hasMore } = await searchPage(
      search,
      signal,
      page * SEARCH_LIMIT
    )
    results.push(...toCallable(entries))
    if (results.length >= WANTED_RESULTS || !hasMore) break
  }
  return results
}

interface CallableSearch {
  /** null without a search */
  results: CallableContact[] | null
  searching: boolean
  failed: boolean
}

interface Answer {
  search: string
  /** null when the search failed */
  results: CallableContact[] | null
}

function toCallableSearch(
  search: string,
  answer: Answer | null
): CallableSearch {
  if (!search) return { results: null, searching: false, failed: false }
  const answered = answer?.search === search
  return {
    results: answer?.results ?? [],
    searching: !answered,
    failed: answered && answer.results === null
  }
}

/** The contacts a search finds that can be called. */
export function useCallableSearch(query: string): CallableSearch {
  // Each page of contacts loaded meanwhile gives another function: the search
  // must not start again for it
  const searchPage = useContactPageSearch()
  const startSearch = useEffectEvent((search: string, signal: AbortSignal) =>
    searchCallable(searchPage, search, signal)
  )
  const booksLoading = useAppSelector(state => state.contacts.loading)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const search = query.trim()

  useEffect(() => {
    if (!search) {
      setAnswer(null)
      return
    }
    if (booksLoading) return
    const controller = new AbortController()
    const settle = (results: CallableContact[] | null): void => {
      if (!controller.signal.aborted) setAnswer({ search, results })
    }
    const timer = setTimeout(() => {
      startSearch(search, controller.signal)
        .then(settle)
        .catch(() => settle(null))
    }, DEBOUNCE_MS)
    return (): void => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [search, booksLoading])

  return toCallableSearch(search, answer)
}
