import {
  IconButton,
  Stack,
  Tooltip,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import { Burger, Icon, Magnifier } from '@linagora/twake-icons'
import { useI18n } from 'twake-i18n'
import { useAppSelector } from '@common/app/hooks'
import {
  selectBook,
  selectContactEntries
} from '@common/features/Contacts/contactsSelectors'
import { useSearchParams } from 'react-router'
import { ThemePicker } from '@common/components/ThemePicker/ThemePicker'
import { ImportContactsButton } from './ImportContactsButton'
import { AddressBookMobileActions } from './AddressBookActions/AddressBookMobileActions'

export interface MobileTopBarProps {
  onOpenSidebar: () => void
  onToggleSearch: () => void
  isAddressBookPage: boolean
  title?: string
  addressBookId?: string
}

export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  onOpenSidebar,
  onToggleSearch,
  isAddressBookPage,
  title,
  addressBookId
}) => {
  const { t } = useI18n()
  const { isDesktop, isExtraLarge } = useBreakpoints()
  const [searchParams] = useSearchParams()
  const scope = addressBookId
    ? undefined
    : searchParams.get('scope') === 'shared'
      ? 'shared'
      : 'mine'
  const entries = useAppSelector(state =>
    selectContactEntries(state, addressBookId, scope)
  )
  const book = useAppSelector(state => selectBook(state, addressBookId))

  if (isDesktop || isExtraLarge) return

  return (
    <Stack
      direction="row"
      className="u-flex-items-center u-flex-justify-between"
    >
      <Stack
        direction="row"
        spacing={1}
        className="u-flex-items-center u-flex-auto u-ov-hidden"
      >
        <Tooltip title={t('contacts.nav.menu')}>
          <IconButton
            aria-label={t('contacts.nav.menu')}
            onClick={onOpenSidebar}
          >
            <Icon icon={Burger} />
          </IconButton>
        </Tooltip>
        {isAddressBookPage && (
          <Typography
            variant="h6"
            component="h1"
            className="u-fw-bold u-fz-medium"
            title={title}
            noWrap
          >
            {title}
          </Typography>
        )}
      </Stack>
      <Stack
        direction="row"
        spacing={0.5}
        className="u-flex-items-center u-flex-shrink-0"
      >
        {isAddressBookPage && entries.length > 0 && (
          <ImportContactsButton addressBookId={addressBookId} />
        )}
        {isAddressBookPage && book && <AddressBookMobileActions book={book} />}
        {!isAddressBookPage && (
          <Tooltip title={t('contacts.nav.search')}>
            <IconButton
              aria-label={t('contacts.nav.search')}
              onClick={onToggleSearch}
            >
              <Icon icon={Magnifier} />
            </IconButton>
          </Tooltip>
        )}
        <ThemePicker />
      </Stack>
    </Stack>
  )
}
