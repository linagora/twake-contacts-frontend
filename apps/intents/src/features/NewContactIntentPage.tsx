import { useAppDispatch, useAppSelector } from '@common/app/hooks'
import { Loading } from '@common/components/Loading/Loading'
import {
  clearContactsError,
  createContact,
  fetchContact
} from '@common/features/Contacts/ContactsSlice'
import { DEFAULT_ADDRESS_BOOK_ID } from '@common/features/Contacts/constants'
import { selectWritableBooks } from '@common/features/Contacts/contactsSelectors'
import type { Contact } from '@common/features/Contacts/contactsTypes'
import { useContactSearch } from '@common/features/Contacts/hooks/useContactSearch'
import type { RejectedError } from '@common/utils/errorUtils'
import { Alert } from '@linagora/twake-mui'
import {
  ContactForm,
  EMPTY_CONTACT_FORM_VALUES,
  makeContactFromForm,
  type ContactFormValues
} from '@private/features/Contacts/ContactForm'
import type { IntentServiceAPI } from 'cozy-interapp'
import type { JSX } from 'react'
import { useState } from 'react'
import { useI18n } from 'twake-i18n'
import { IntentFrame, useNotifyShown, useSettle } from './IntentFrame'
import {
  createdContact,
  findDuplicateEmails,
  splitName,
  type CreatedContact,
  type NewContactData
} from './newContactIntent'

// The HTTP status of a rejected thunk, as unwrap throws it
const statusOf = (err: unknown): number | undefined =>
  typeof err === 'object' && err !== null && 'status' in err
    ? (err as RejectedError).status
    : undefined

function makeInitialValues(
  { email, name }: NewContactData,
  writableBookIds: string[]
): ContactFormValues {
  return {
    ...EMPTY_CONTACT_FORM_VALUES,
    ...splitName(name),
    emails: [{ type: '', value: email }],
    addressBookId: writableBookIds.includes(DEFAULT_ADDRESS_BOOK_ID)
      ? DEFAULT_ADDRESS_BOOK_ID
      : (writableBookIds[0] ?? DEFAULT_ADDRESS_BOOK_ID)
  }
}

export interface NewContactIntentPageProps {
  service: IntentServiceAPI
  /** Read once, when the form opens */
  data: NewContactData
  /** Told while a save is in flight, whose outcome then decides (IntentPage) */
  onSavingChange: (isSaving: boolean) => void
}

/**
 * The form of a new contact alone in the frame of the intent
 * `CREATE io.cozy.contacts`, opened with the address (and the name) the
 * client sent: the form of Contacts, laid out as a dialog. A contact that
 * has the address already is not shown in the form: the client gets its
 * addresses with the saved contact and warns. Saved, the client gets the
 * contact (CreatedContact);
 * cancelled, null. A failed save shows the error over the form and tells the
 * client nothing. Used by IntentPage.
 */
export function NewContactIntentPage({
  service,
  data,
  onSavingChange
}: NewContactIntentPageProps): JSX.Element {
  const { t } = useI18n()
  const dispatch = useAppDispatch()
  const openpaasId = useAppSelector(state => state.user.userData.openpaasId)
  const writableBooks = useAppSelector(selectWritableBooks)
  const error = useAppSelector(state => state.contacts.error)
  const settle = useSettle<CreatedContact>(service)
  const searchContacts = useContactSearch()
  // One card per intent: every save writes the same one, so that a save whose
  // answer was lost (the card stored all the same) is not created twice
  const [contactId] = useState(() => crypto.randomUUID())
  // The book of the first save, where the card may exist: the form keeps it
  const [triedBookId, setTriedBookId] = useState<string | null>(null)
  // The books are loaded with the sign-in (IntentsApp); none to save into
  // fails the intent (IntentPage)
  const isShown = writableBooks.length > 0
  useNotifyShown(service, isShown)

  // Read once the books are known: the form keeps its own state after
  const [initialValues, setInitialValues] = useState<ContactFormValues | null>(
    null
  )
  if (isShown && initialValues === null) {
    setInitialValues(
      makeInitialValues(
        data,
        writableBooks.map(book => book.id)
      )
    )
  }

  if (!isShown || initialValues === null) return <Loading />

  // Creates the card and resolves with what the server holds. Refused with
  // 412, a failed save stored it already (nobody else knows its id): that
  // card, read again, is the contact created, never written over, since
  // another editor of a shared book may have changed it since
  const saveNewContact = async (
    userId: string,
    addressBookId: string,
    contact: Contact
  ): Promise<Contact> => {
    try {
      await dispatch(createContact({ userId, addressBookId, contact })).unwrap()
      return contact
    } catch (err) {
      if (statusOf(err) !== 412) throw err
      // The error of the refusal stays over the form until the card is read:
      // a failed read leaves it there, and Save tries again
      const { contact: saved } = await dispatch(
        fetchContact({ addressBookId, contactId: contact.id })
      ).unwrap()
      dispatch(clearContactsError())
      return saved
    }
  }

  const handleSubmit = async (values: ContactFormValues): Promise<void> => {
    if (!openpaasId) return
    onSavingChange(true)
    // The client gets the contact the user saved, not the card read back
    // after it (another editor of a shared book may have written it since),
    // unless an earlier save stored it (saveNewContact)
    const contact = { ...makeContactFromForm(values), id: contactId }
    // The book is locked from the first save on: every save writes the card
    // where an earlier one may have stored it
    setTriedBookId(values.addressBookId)
    try {
      const duplicateEmails = await findDuplicateEmails(
        searchContacts,
        contact.emails.map(({ value }) => value),
        contactId
      )
      const saved = await saveNewContact(
        openpaasId,
        values.addressBookId,
        contact
      )
      settle(createdContact(values.addressBookId, saved, duplicateEmails))
    } catch {
      // The error of the contacts slice shows over the form; the card may
      // exist all the same
    } finally {
      onSavingChange(false)
    }
  }

  // Closed after a failed save, the client is told what the server holds:
  // the contact when the card was stored, null when not, and the intent fails
  // when that cannot be known
  const handleClose = async (): Promise<void> => {
    if (triedBookId === null || !openpaasId) {
      settle(null)
      return
    }
    onSavingChange(true)
    try {
      const { contact } = await dispatch(
        fetchContact({ addressBookId: triedBookId, contactId })
      ).unwrap()
      settle(createdContact(triedBookId, contact, []))
    } catch (err) {
      settle(
        statusOf(err) === 404
          ? null
          : new Error(
              'Twake Contacts cannot tell whether the contact was saved'
            )
      )
    } finally {
      onSavingChange(false)
    }
  }

  return (
    <IntentFrame service={service}>
      <ContactForm
        title={t('contacts.form.createTitle')}
        addressBooks={writableBooks}
        initialValues={initialValues}
        addressBookDisabled={triedBookId !== null}
        onCancel={handleClose}
        onSubmit={handleSubmit}
        notice={
          error && (
            <Alert
              severity="error"
              closeText={t('contacts.form.close')}
              onClose={() => dispatch(clearContactsError())}
            >
              {t(error)}
            </Alert>
          )
        }
      />
    </IntentFrame>
  )
}
