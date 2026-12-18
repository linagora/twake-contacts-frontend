import {
  Button,
  DialogActions,
  DialogCloseButton,
  DialogContent,
  DialogTitle,
  Menu,
  MenuItem,
  Stack,
  useBreakpoints
} from '@linagora/twake-mui'
import {
  Icon,
  Left,
  LocationOutlined,
  Plus,
  Telephone,
  Email
} from '@linagora/twake-icons'
import { AddressBook, Contact } from '@common/features/Contacts/contactsTypes'
import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useI18n } from 'twake-i18n'
import { AvatarHeader } from './fields/AvatarHeader'
import { ContactActionsBar } from '../ContactActionsMenu'
import { DeleteContactDialog } from '../DeleteContactDialog'
import { NameFields } from './fields/NameFields'
import { AddressBookField } from './fields/AddressBookField'
import { MatrixIdField } from './fields/MatrixIdField'
import { EntryList } from './EntryList'
import { FILLED_FORM_COLUMNS, FormColumnsContext } from './FormRow'
import { DuplicateEmailAlert } from './DuplicateEmailAlert'
import { useDuplicateEmails } from './useDuplicateEmails'
import { isValidEmail } from '@common/utils/validation'
import { getAddressBookDisplayName } from '@common/features/Contacts/contactsUtils'
import {
  ContactFormValues,
  ContactFormListKey,
  ContactFormEntry,
  PHONE_TYPES,
  EMAIL_TYPES,
  ADDRESS_TYPES,
  EMPTY_CONTACT_FORM_VALUES,
  makeFormValuesFromContact,
  makeContactFromForm
} from './types'

export type { ContactFormValues, ContactFormEntry }
export {
  EMPTY_CONTACT_FORM_VALUES,
  makeFormValuesFromContact,
  makeContactFromForm
}

interface ContactFormProps {
  title?: string
  addressBooks: AddressBook[]
  initialValues: ContactFormValues
  addressBookDisabled?: boolean
  /**
   * Where Back goes. With onCancel instead, the form is laid out as a dialog
   * (the frame of another app's dialog): its title and a close button that
   * calls onCancel, Save in the actions at the bottom
   */
  backTo?: string
  /** May wait (the outcome of a failed save): the form waits with it */
  onCancel?: () => void | Promise<void>
  onSubmit: (values: ContactFormValues) => void | Promise<void>
  contact?: Contact
  onDelete?: () => void
  checkDuplicateEmails?: boolean
  /** Shown at the top of the content of the dialog (with onCancel) */
  notice?: ReactNode
}

export const ContactForm: React.FC<ContactFormProps> = ({
  title,
  addressBooks,
  initialValues,
  addressBookDisabled = false,
  backTo = '/contacts',
  onCancel,
  onSubmit,
  contact,
  onDelete,
  checkDuplicateEmails = false,
  notice
}) => {
  const { t } = useI18n()
  const { isMobile } = useBreakpoints()
  const [values, setValues] = useState<ContactFormValues>(initialValues)
  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)
  const { checkEmail, getDuplicates } = useDuplicateEmails(checkDuplicateEmails)

  const displayName = [values.givenName.trim(), values.familyName.trim()]
    .filter(Boolean)
    .join(' ')

  const setField = <K extends keyof ContactFormValues>(
    key: K,
    value: ContactFormValues[K]
  ): void => {
    setValues(prev => ({ ...prev, [key]: value }))
  }

  const updateEntry =
    (key: ContactFormListKey) =>
    (index: number, patch: Partial<ContactFormEntry>): void => {
      setField(
        key,
        values[key].map((entry, i) =>
          i === index ? { ...entry, ...patch } : entry
        )
      )
    }

  const addEntry = (key: ContactFormListKey, type: string): void => {
    setField(key, [...values[key], { type, value: '' }])
  }

  const removeEntry =
    (key: ContactFormListKey) =>
    (index: number): void => {
      setField(
        key,
        values[key].filter((_, i) => i !== index)
      )
      if (key === 'emails') {
        setTouchedEmails(prev => prev.filter((_, i) => i !== index))
      }
    }

  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [addButtonEl, setAddButtonEl] = useState<HTMLButtonElement | null>(null)
  const [touchedEmails, setTouchedEmails] = useState<boolean[]>([])

  const ADD_FIELD_MAP: Record<'phone' | 'email' | 'address', () => void> = {
    phone: () => addEntry('phones', ''),
    email: () => {
      addEntry('emails', '')
      setTouchedEmails(prev => [...prev, false])
    },
    address: () => addEntry('addresses', '')
  }

  const handleAddField = (type: keyof typeof ADD_FIELD_MAP): void => {
    ADD_FIELD_MAP[type]()
    setAddMenuOpen(false)
  }

  const hasInvalidEmail = values.emails.some(
    email => email.value && !isValidEmail(email.value)
  )

  const isMovingContact =
    Boolean(contact) && values.addressBookId !== initialValues.addressBookId

  const moveHint = isMovingContact
    ? t('contacts.form.moveHint', {
        book: getAddressBookDisplayName(
          addressBooks.find(book => book.id === values.addressBookId),
          t
        )
      })
    : undefined

  const canSubmit =
    Boolean(values.addressBookId) &&
    Boolean(values.givenName.trim() || values.familyName.trim()) &&
    !hasInvalidEmail

  const handleSave = async (): Promise<void> => {
    if (submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    try {
      await onSubmit(values)
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  // A save in flight decides the outcome, and closing then would cancel while
  // the contact may be created: one or the other at a time
  const handleCancel = async (): Promise<void> => {
    if (!onCancel || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    try {
      await onCancel()
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const saveButton = (
    <Button
      variant="contained"
      disabled={!canSubmit}
      loading={submitting}
      onClick={() => void handleSave()}
    >
      {t('contacts.form.save')}
    </Button>
  )

  const fields = (
    <>
      <AvatarHeader
        displayName={displayName}
        title={title}
        headingComponent={onCancel ? 'h2' : 'h1'}
      />
      <Stack
        spacing={3}
        className={isMobile || onCancel ? 'u-w-100' : 'u-maw-7'}
      >
        <NameFields
          givenName={values.givenName}
          familyName={values.familyName}
          onChange={(field, value) => setField(field, value)}
        />

        <AddressBookField
          addressBooks={addressBooks}
          value={values.addressBookId}
          disabled={addressBookDisabled}
          helperText={moveHint}
          onChange={value => setField('addressBookId', value)}
        />

        <EntryList
          icon={Telephone}
          entries={values.phones}
          types={PHONE_TYPES}
          label={t('contacts.form.phone')}
          typeLabel={t('contacts.form.phoneType')}
          removeLabel={t('contacts.form.removePhone')}
          onChange={updateEntry('phones')}
          onRemove={removeEntry('phones')}
        />

        <EntryList
          icon={Email}
          entries={values.emails}
          types={EMAIL_TYPES}
          label={t('contacts.form.email')}
          removeLabel={t('contacts.form.removeEmail')}
          onChange={updateEntry('emails')}
          onRemove={removeEntry('emails')}
          onBlur={index => {
            setTouchedEmails(prev => {
              const next = [...prev]
              next[index] = true
              return next
            })
            checkEmail(index, values.emails[index]?.value ?? '')
          }}
          showTypeSelector={false}
          validate={isValidEmail}
          validationMessage={t('contacts.form.invalidEmail')}
          touched={touchedEmails}
          renderEntryFooter={entry => (
            <DuplicateEmailAlert duplicates={getDuplicates(entry.value)} />
          )}
        />

        <MatrixIdField
          value={values.matrixId}
          onChange={value => setField('matrixId', value)}
        />

        <EntryList
          icon={LocationOutlined}
          entries={values.addresses}
          types={ADDRESS_TYPES}
          label={t('contacts.form.address')}
          typeLabel={t('contacts.form.addressType')}
          removeLabel={t('contacts.form.removeAddress')}
          onChange={updateEntry('addresses')}
          onRemove={removeEntry('addresses')}
        />

        <div>
          <Button
            ref={setAddButtonEl}
            variant="text"
            startIcon={<Icon icon={Plus} />}
            onClick={() => setAddMenuOpen(true)}
          >
            {t('contacts.form.addField')}
          </Button>
          <Menu
            anchorEl={addButtonEl}
            open={addMenuOpen}
            onClose={() => setAddMenuOpen(false)}
          >
            <MenuItem onClick={() => handleAddField('phone')}>
              {t('contacts.form.addPhone')}
            </MenuItem>
            <MenuItem onClick={() => handleAddField('email')}>
              {t('contacts.form.addEmail')}
            </MenuItem>
            <MenuItem onClick={() => handleAddField('address')}>
              {t('contacts.form.addAddress')}
            </MenuItem>
          </Menu>
        </div>
      </Stack>
    </>
  )

  if (onCancel) {
    // The frame is the dialog: the dialog parts of twake-mui lay it out, the
    // close button pinned in its corner (IntentFrame is its positioned box)
    return (
      <>
        <DialogTitle component="h1" className="dialogTitleWithClose">
          {title}
        </DialogTitle>
        <DialogCloseButton
          disabled={submitting}
          onClick={() => void handleCancel()}
        />
        <DialogContent>
          <FormColumnsContext value={isMobile ? 12 : FILLED_FORM_COLUMNS}>
            <Stack spacing={3} useFlexGap>
              {notice}
              {fields}
            </Stack>
          </FormColumnsContext>
        </DialogContent>
        <DialogActions>{saveButton}</DialogActions>
      </>
    )
  }

  return (
    <Stack spacing={3} useFlexGap>
      <Stack direction="row" className="u-flex u-flex-justify-between">
        <Button
          component={Link}
          to={backTo}
          variant="text"
          startIcon={<Icon icon={Left} />}
        >
          {t('contacts.back')}
        </Button>
        <ContactActionsBar
          primaryAction={saveButton}
          onDelete={
            contact && onDelete ? () => setShowDeleteDialog(true) : undefined
          }
        />
      </Stack>

      {fields}
      {showDeleteDialog && contact && onDelete && (
        <DeleteContactDialog
          contact={contact}
          onClose={() => setShowDeleteDialog(false)}
          onConfirm={() => {
            setShowDeleteDialog(false)
            onDelete()
          }}
        />
      )}
    </Stack>
  )
}
