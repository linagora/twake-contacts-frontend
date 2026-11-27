import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import {
  clearContactsError,
  clearListingFailures,
  fetchMoreContacts,
  setContactSort
} from '@common/features/Contacts/ContactsSlice'
import {
  BookScope,
  selectBook,
  selectContactEntries,
  selectListingKeyToLoadMore
} from '@common/features/Contacts/contactsSelectors'
import { getAddressBookDisplayName } from '@common/features/Contacts/contactsUtils'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'
import { Icon, Left } from '@linagora/twake-icons'
import {
  Button,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import { useCallback, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useI18n } from 'twake-i18n'
import { ContactsLoadErrorState } from './ContactsLoadErrorState'
import { ContactsTable } from './ContactsTable'
import { useContactRouteParams } from './contactPath'
import { useFocusHeadingOnArrival } from './focusHeadingOnArrival'
import { NoContactsEmptyState } from './NoContactsEmptyState'
import { ImportContactsButton } from './ImportContactsButton'
import { AddressBookHeader } from './AddressBookActions/AddressBookHeader'
import {
  useAddressBooksFailed,
  useLoadAddressBooks
} from './useLoadAddressBooks'

export const AddressBookPage: React.FC = () => {
  const { t } = useI18n()
  const { isMobile, isTablet, isDesktop, isExtraLarge } = useBreakpoints()
  const dispatch = useAppDispatch()
  const { addressBookId } = useContactRouteParams()
  const openpaasId = useAppSelector(state => state.user.userData.openpaasId)
  const book = useAppSelector(state => selectBook(state, addressBookId))
  const loading = useAppSelector(state => state.contacts.loading)
  const addressBooksFailed = useAddressBooksFailed()
  const loadAddressBooks = useLoadAddressBooks()
  const sort = useAppSelector(state => state.contacts.sort)
  const headingRef = useFocusHeadingOnArrival<HTMLHeadingElement>()

  const [searchParams, setSearchParams] = useSearchParams()
  const selectedTab: BookScope =
    searchParams.get('scope') === 'shared' ? 'shared' : 'mine'
  // no reset when switching books: the tab lives in the URL, which the
  // sidebar links replace, so /contacts starts again on 'mine'

  const scope = addressBookId ? undefined : selectedTab

  const entries = useAppSelector(state =>
    selectContactEntries(state, addressBookId, scope)
  )

  const listingKeyToLoadMore = useAppSelector(state =>
    selectListingKeyToLoadMore(state, addressBookId, scope)
  )

  const listingToLoadMore = useAppSelector(state =>
    listingKeyToLoadMore
      ? state.contacts.listings[listingKeyToLoadMore]
      : undefined
  )
  const loadFailed = !!listingToLoadMore?.failed
  const loadingMore = !!listingToLoadMore?.loadingRequestId

  // A list with a page to load and nothing to show, as after a sort, shows
  // the table with a page of skeleton rows: the table stays mounted, keeping
  // its headers and height. A list whose first page failed shows an error.
  // Books that failed to load are unknown: neither empty nor missing.
  const showTable =
    !addressBooksFailed &&
    (entries.length > 0 || loading || (!!listingKeyToLoadMore && !loadFailed))

  const title = addressBookId
    ? getAddressBookDisplayName(book, t)
    : t('contacts.myContacts')

  const bookNotFound =
    !!addressBookId && !book && !loading && !addressBooksFailed

  const pageTitle = (): string => {
    if (bookNotFound) return t('contacts.addressBookNotFound')
    if (scope === 'shared') return t('contacts.tabs.shared')
    return title
  }

  useDocumentTitle(pageTitle())

  const loadMore = useCallback(() => {
    // pages are read once the books are known, to place their contacts
    if (!openpaasId || loading || addressBooksFailed || !listingKeyToLoadMore)
      return
    void dispatch(
      fetchMoreContacts({
        userId: openpaasId,
        listingKey: listingKeyToLoadMore
      })
    )
  }, [dispatch, openpaasId, loading, addressBooksFailed, listingKeyToLoadMore])

  const retryLoad = useCallback(() => {
    dispatch(clearContactsError())
    dispatch(clearListingFailures())
    loadMore()
  }, [dispatch, loadMore])

  // a listing that failed loads again on the next visit of its view
  useEffect(() => {
    dispatch(clearListingFailures())
  }, [dispatch, addressBookId, scope])

  // The table only reports the end of the rows it shows: the first page of a
  // listing, as after the books are loaded again, and the pages of a list
  // still showing nothing are requested here
  useEffect(() => {
    if (!listingToLoadMore || entries.length === 0) loadMore()
  }, [listingToLoadMore, entries.length, loadMore])

  if (bookNotFound) {
    return (
      <Stack spacing={3}>
        <Button
          component={Link}
          to="/contacts"
          variant="text"
          startIcon={<Icon icon={Left} />}
        >
          {t('contacts.back')}
        </Button>
        <Typography
          // on phones, the top bar title is already the page h1
          component={isMobile ? 'p' : 'h1'}
          variant="body1"
          color="text.secondary"
        >
          {t('contacts.addressBookNotFound')}
        </Typography>
      </Stack>
    )
  }

  const renderContent = (): React.ReactNode => {
    if (addressBooksFailed) {
      return <ContactsLoadErrorState onRetry={loadAddressBooks} />
    }
    if (showTable) {
      return (
        <>
          <ContactsTable
            key={`${addressBookId ?? 'all'}-${scope ?? ''}`}
            entries={entries}
            onEndReached={loadMore}
            sort={sort}
            onSortChange={newSort => dispatch(setContactSort(newSort))}
            loading={loading}
            loadingMore={loadingMore || (entries.length === 0 && !loadFailed)}
          />
          {loadFailed && <ContactsLoadErrorState onRetry={retryLoad} />}
        </>
      )
    }
    if (loadFailed) {
      return <ContactsLoadErrorState onRetry={retryLoad} />
    }
    return (
      <NoContactsEmptyState
        action={
          scope === 'shared' ? null : (
            <ImportContactsButton addressBookId={addressBookId} />
          )
        }
      />
    )
  }

  const isWideScreen = isDesktop || isExtraLarge
  const isCompactScreen = isMobile || isTablet
  const canShowImport = isWideScreen && showTable
  const canShowBookHeader = Boolean(
    book && addressBookId && !isCompactScreen && !loading
  )

  const importButton = canShowImport && (
    <ImportContactsButton addressBookId={addressBookId} />
  )

  // Let the page's Content scroll the empty state when it outgrows the pane.
  const pageClassName =
    showTable || loadFailed || addressBooksFailed
      ? 'u-flex-auto u-ov-hidden'
      : 'u-flex-auto'

  if (canShowBookHeader && book) {
    return (
      <Stack spacing={2} className={pageClassName}>
        <AddressBookHeader book={book} headingRef={headingRef}>
          {importButton}
        </AddressBookHeader>
        {renderContent()}
      </Stack>
    )
  }

  return (
    <Stack spacing={2} className={pageClassName}>
      <Stack
        direction="row"
        className="u-flex-justify-between u-flex-items-center"
      >
        {loading ? (
          <Skeleton variant="text" width={200} height={40} />
        ) : (
          <Stack
            direction="row"
            className="u-flex-items-center u-w-100"
            spacing={2}
          >
            {isWideScreen && (
              <Typography
                variant="h4"
                component="h1"
                ref={headingRef}
                tabIndex={-1}
              >
                {title}
              </Typography>
            )}
            {!addressBookId && (
              <Tabs
                className={isMobile ? 'u-w-100' : ''}
                value={selectedTab}
                onChange={(_e, value: BookScope) =>
                  setSearchParams(previous => {
                    const next = new URLSearchParams(previous)
                    if (value === 'shared') next.set('scope', value)
                    else next.delete('scope')
                    return next
                  })
                }
                segmented
              >
                <Tab value="mine" label={t('contacts.tabs.mine')} />
                <Tab value="shared" label={t('contacts.tabs.shared')} />
              </Tabs>
            )}
          </Stack>
        )}
        {importButton}
      </Stack>
      {renderContent()}
    </Stack>
  )
}
