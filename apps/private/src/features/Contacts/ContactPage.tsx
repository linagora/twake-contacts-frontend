import { addressBookPath, useContactRouteParams } from './contactPath'
import { translateContactType } from '@common/locales/dynamicKeys'
import {
  formatAddress,
  isHiddenAddressBook
} from '@common/features/Contacts/contactsUtils'
import { useDocumentTitle } from '@common/hooks/useDocumentTitle'
import {
  Copy,
  CrossSmall,
  Email,
  Icon,
  Label,
  Left,
  LocationOutlined,
  Matrix,
  Telephone
} from '@linagora/twake-icons'
import {
  Alert,
  Button,
  Chip,
  IconButton,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Snackbar,
  Stack,
  Tooltip,
  Typography,
  useBreakpoints
} from '@linagora/twake-mui'
import cx from 'classnames'
import { useState } from 'react'

import { Link, useLocation, useNavigate } from 'react-router'
import { useI18n } from 'twake-i18n'
import { ContactActionsMenu } from './ContactActionsMenu'
import { AvatarHeader } from './ContactForm/fields/AvatarHeader'
import { ContactQuickActions } from './ContactQuickActions'
import { ContactDetailsSkeleton } from './ContactSkeletons'
import {
  FOCUS_HEADING_STATE,
  useFocusHeadingOnArrival
} from './focusHeadingOnArrival'
import { useContact } from './useContact'

interface ContactFieldProps {
  icon: React.ComponentType
  kindLabel: string
  value: string
  type?: string | null
  copyLabel?: string
  copyToastMessage?: string
}

const ContactField: React.FC<ContactFieldProps> = ({
  icon,
  kindLabel,
  value,
  type,
  copyLabel,
  copyToastMessage
}) => {
  const [snackbarOpen, setSnackbarOpen] = useState(false)
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()

  const handleCopy = (): void => {
    void navigator.clipboard.writeText(value)
    if (copyToastMessage) {
      setSnackbarOpen(true)
    }
  }

  const handleCloseSnackbar = (): void => {
    setSnackbarOpen(false)
  }

  return (
    <>
      <ListItem
        disableGutters
        className="u-flex u-flex-items-center"
        style={{
          width: 'fit-content',
          maxWidth: isMobile ? '100%' : '50%',
          gap: 4
        }}
      >
        <ListItemIcon>
          <Icon icon={icon} aria-hidden />
        </ListItemIcon>
        <span className="u-visuallyhidden">{kindLabel}</span>
        <Tooltip title={value}>
          <ListItemText
            primary={value}
            slotProps={{ primary: { noWrap: true } }}
          />
        </Tooltip>
        <div
          className={cx('u-flex u-flex-items-center u-row-xs', {
            'u-ml-half': !!type
          })}
        >
          {type && (
            <Typography variant="body2" color="text.secondary">
              {translateContactType(type, t)}
            </Typography>
          )}
          {copyLabel && (
            <Tooltip placement="right" title={copyLabel}>
              <IconButton
                aria-label={copyLabel}
                onClick={handleCopy}
                size="small"
                className="u-mr-auto"
              >
                <Icon icon={Copy} aria-hidden />
              </IconButton>
            </Tooltip>
          )}
        </div>
      </ListItem>
      {copyToastMessage && (
        <Snackbar
          anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
          open={snackbarOpen}
          autoHideDuration={3000}
          onClose={handleCloseSnackbar}
        >
          <Alert
            variant="filled"
            severity="success"
            onClose={handleCloseSnackbar}
            sx={{ width: '100%' }}
            action={
              <IconButton
                size="small"
                color="inherit"
                aria-label={t('common.ok')}
                onClick={handleCloseSnackbar}
              >
                <Icon icon={CrossSmall} aria-hidden />
              </IconButton>
            }
          >
            {copyToastMessage}
          </Alert>
        </Snackbar>
      )}
    </>
  )
}

interface ContactPageLocationState {
  from?: string
}

export const ContactPage: React.FC = () => {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const { addressBookId = '', contactId } = useContactRouteParams()
  const { contact, loading } = useContact(addressBookId, contactId)
  // The list the contact was opened from, falling back to its own book
  const backTo =
    (location.state as ContactPageLocationState | null)?.from ??
    (isHiddenAddressBook(addressBookId)
      ? '/contacts'
      : addressBookPath(addressBookId))
  const handleDeleted = (): void =>
    void navigate(backTo, { state: FOCUS_HEADING_STATE })
  const headingRef = useFocusHeadingOnArrival<HTMLHeadingElement>()

  useDocumentTitle(
    loading ? undefined : (contact?.displayName ?? t('contacts.notFound'))
  )

  if (loading) {
    return <ContactDetailsSkeleton />
  }

  return (
    <Stack spacing={3}>
      <Stack direction="row" className="u-flex u-flex-justify-between">
        <Button
          component={Link}
          to={backTo}
          variant="text"
          startIcon={<Icon icon={Left} aria-hidden />}
        >
          {t('contacts.back')}
        </Button>
        {contact && (
          <ContactActionsMenu
            contact={contact}
            addressBookId={addressBookId ?? ''}
            onDeleted={handleDeleted}
          />
        )}
      </Stack>
      {!contact ? (
        <Typography component="h1" variant="body1" color="text.secondary">
          {t('contacts.notFound')}
        </Typography>
      ) : (
        <>
          <AvatarHeader
            displayName={contact.displayName}
            headingRef={headingRef}
          />
          <ContactQuickActions
            contact={contact}
            addressBookId={addressBookId}
          />
          <List>
            {!!contact.categories?.length && (
              <ListItem disableGutters>
                <ListItemIcon>
                  <Icon icon={Label} aria-hidden />
                </ListItemIcon>
                <span className="u-visuallyhidden">{t('contacts.team')}</span>
                <Stack direction="row" spacing={1}>
                  {contact.categories.map(category => (
                    <Chip key={category} label={category} size="small" square />
                  ))}
                </Stack>
              </ListItem>
            )}
            {contact.phones?.map(phone => (
              <ContactField
                key={phone.value}
                icon={Telephone}
                kindLabel={t('contacts.phone')}
                value={phone.value}
                type={phone.type}
                copyLabel={t('contacts.copy')}
                copyToastMessage={t('contacts.phoneWasCopied')}
              />
            ))}
            {contact.emails.map(email => (
              <ContactField
                key={email.value}
                icon={Email}
                kindLabel={t('contacts.email')}
                value={email.value}
                copyLabel={t('contacts.copy')}
                copyToastMessage={t('contacts.emailWasCopied')}
              />
            ))}
            {contact.socialProfiles
              ?.filter(profile => profile.type === 'matrix')
              .map(profile => (
                <ContactField
                  key={profile.value}
                  icon={Matrix}
                  kindLabel={t('contacts.form.matrixId')}
                  value={profile.value}
                  copyLabel={t('contacts.copy')}
                  copyToastMessage={t('contacts.socialProfileWasCopied')}
                />
              ))}
            {contact.addresses?.map(address => (
              <ContactField
                key={formatAddress(address)}
                icon={LocationOutlined}
                kindLabel={t('contacts.form.address')}
                value={formatAddress(address)}
                type={address.type}
                copyToastMessage={t('contacts.addressWasCopied')}
              />
            ))}
          </List>
        </>
      )}
    </Stack>
  )
}
