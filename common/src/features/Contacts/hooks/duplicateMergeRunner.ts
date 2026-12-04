import { toOperationError } from '@common/utils/errorUtils'
import { AppDispatch } from '@common/app/store'
import { BookAudience, toBookAudience } from '../bookAudience'
import {
  fetchAddressBookDetails,
  fetchContactForMerge,
  fetchContactsPage
} from '../ContactsDao'
import { COLLECTED_ADDRESS_BOOK_ID } from '../constants'
import { deleteContact, updateContact } from '../ContactsSlice'
import { AddressBook, Contact } from '../contactsTypes'
import {
  dismissedDuplicatePairs,
  dismissedDuplicateUrns,
  duplicateContactUrn,
  duplicateDismissalProperty
} from '../duplicateDismissals'
import {
  DuplicateContactEntry,
  DuplicateContactGroup
} from '../mergeContactsTypes'
import {
  buildMergedContactPlan,
  contactValueKey,
  findDuplicateContactGroups,
  MergeContactError
} from '../mergeContactsUtils'

export interface MergedContactTarget {
  addressBookId: string
  contactId: string
}

interface ContactSnapshot {
  addressBookId: string
  contact: Contact
  etag: string
}

function appendUnseenEntries(
  target: DuplicateContactEntry[],
  incoming: DuplicateContactEntry[],
  seenIds: Set<string>
): void {
  for (const entry of incoming) {
    const key = duplicateContactUrn(entry)
    if (!seenIds.has(key)) {
      seenIds.add(key)
      target.push(entry)
    }
  }
}

async function fetchAllBookContacts(
  userId: string,
  book: AddressBook
): Promise<DuplicateContactEntry[]> {
  const seenIds = new Set<string>()
  const entries: DuplicateContactEntry[] = []
  let after: string | null = null

  while (true) {
    const previousAfter: string | null = after
    const page = await fetchContactsPage(
      userId,
      book,
      { after, sort: { by: 'fn', order: 'asc' }, cache: 'no-store' },
      false
    )
    appendUnseenEntries(entries, page.entries, seenIds)
    after = page.next || null
    if (!after || after === previousAfter) break
  }

  return entries
}

export async function loadPersonalBookDuplicates(
  userId: string,
  books: AddressBook[]
): Promise<DuplicateContactGroup[]> {
  const bookEntries = await Promise.all(
    books.map(book => fetchAllBookContacts(userId, book))
  )
  return findDuplicateContactGroups(bookEntries.flat())
}

const findGroupBook = (
  books: AddressBook[],
  addressBookId: string
): AddressBook => {
  const book = books.find(b => b.id === addressBookId)
  if (!book) throw new MergeContactError('changed')
  return book
}

async function fetchBookAudience(book: AddressBook): Promise<BookAudience> {
  return toBookAudience(await fetchAddressBookDetails(book.userId, book.id))
}

/**
 * Reads, at merge time, who can read each book of the group: a book may have
 * been shared or published since the scan. A group in one book needs none.
 */
async function fetchGroupAudiences(
  snapshots: ContactSnapshot[],
  books: AddressBook[]
): Promise<Map<string, BookAudience>> {
  const bookIds = [
    ...new Set(
      snapshots
        .map(entry => entry.addressBookId)
        .filter(id => id !== COLLECTED_ADDRESS_BOOK_ID)
    )
  ]
  if (bookIds.length < 2) return new Map()
  const audiences = await Promise.all(
    bookIds.map(
      async id =>
        [id, await fetchBookAudience(findGroupBook(books, id))] as const
    )
  )
  return new Map(audiences)
}

async function fetchEntrySnapshot(
  entry: DuplicateContactEntry,
  books: AddressBook[]
): Promise<ContactSnapshot | null> {
  const book = findGroupBook(books, entry.addressBookId)
  try {
    const fetched = await fetchContactForMerge(book, entry.contact.id)
    return { addressBookId: entry.addressBookId, ...fetched }
  } catch (err) {
    if (toOperationError(err, 'read').reason === 'notFound') return null
    throw err
  }
}

/**
 * Compares user-visible contact fields rather than wire/opaque vCard metadata
 * (`passthroughProps`, `propertyParams`, `uidProperty`, `carriedGroups`,
 * `birthdayProp`), which can differ between the book listing and card GET.
 */
function contactComparisonKey(contact: Contact): string {
  return contactValueKey({
    id: contact.id,
    displayName: contact.displayName,
    name: contact.name,
    nicknames: contact.nicknames,
    birthday: contact.birthday,
    emails: contact.emails,
    phones: contact.phones,
    addresses: contact.addresses,
    socialProfiles: contact.socialProfiles,
    urls: contact.urls,
    org: contact.org,
    title: contact.title,
    role: contact.role,
    categories: contact.categories,
    note: contact.note
  })
}

function hasGroupChanged(
  group: DuplicateContactGroup,
  snapshots: ContactSnapshot[]
): boolean {
  if (snapshots.length !== group.entries.length) return true
  return snapshots.some(
    (entry, index) =>
      contactComparisonKey(entry.contact) !==
      contactComparisonKey(group.entries[index].contact)
  )
}

function findSnapshotEtag(
  snapshots: ContactSnapshot[],
  addressBookId: string,
  contactId: string
): string | undefined {
  const match = snapshots.find(
    entry =>
      entry.addressBookId === addressBookId && entry.contact.id === contactId
  )
  return match?.etag
}

export interface ExecuteGroupMergeParams {
  dispatch: AppDispatch
  userId: string
  group: DuplicateContactGroup
  books: AddressBook[]
  refreshGroup: (entries: DuplicateContactEntry[]) => void
}

async function readGroupSnapshots(
  group: DuplicateContactGroup,
  books: AddressBook[],
  refreshGroup: ExecuteGroupMergeParams['refreshGroup']
): Promise<ContactSnapshot[]> {
  const results = await Promise.all(
    group.entries.map(entry => fetchEntrySnapshot(entry, books))
  )
  const snapshots = results.filter(
    (entry): entry is ContactSnapshot => entry !== null
  )
  if (hasGroupChanged(group, snapshots)) {
    refreshGroup(snapshots)
    throw new MergeContactError('changed')
  }
  return snapshots
}

async function saveContactDismissals(
  dispatch: AppDispatch,
  userId: string,
  snapshot: ContactSnapshot,
  peerUrns: string[]
): Promise<void> {
  const existing = dismissedDuplicateUrns(snapshot.contact)
  const additions = peerUrns.filter(urn => !existing.has(urn))
  if (additions.length === 0) return

  const saved = await dispatch(
    updateContact({
      userId,
      addressBookId: snapshot.addressBookId,
      contact: {
        ...snapshot.contact,
        etag: snapshot.etag,
        passthroughProps: [
          ...(snapshot.contact.passthroughProps ?? []),
          ...additions.map(duplicateDismissalProperty)
        ]
      }
    })
  ).unwrap()
  const stored = dismissedDuplicateUrns(saved.contact)
  if (!additions.every(urn => stored.has(urn))) {
    throw new Error('Missing saved duplicate dismissal')
  }
}

export async function executeGroupDismissal({
  dispatch,
  userId,
  group,
  books,
  refreshGroup
}: ExecuteGroupMergeParams): Promise<void> {
  const snapshots = await readGroupSnapshots(group, books, refreshGroup)
  const urns = snapshots.map(duplicateContactUrn)

  for (const [index, snapshot] of snapshots.entries()) {
    const peerUrns = urns.filter((_, peer) => peer !== index)
    await saveContactDismissals(dispatch, userId, snapshot, peerUrns)
  }
}

async function deleteMergedSources(
  dispatch: AppDispatch,
  userId: string,
  snapshots: ContactSnapshot[],
  toDelete: { addressBookId: string; contactId: string }[]
): Promise<void> {
  for (const item of toDelete) {
    await dispatch(
      deleteContact({
        userId,
        addressBookId: item.addressBookId,
        contactId: item.contactId,
        ignoreNotFound: true,
        etag: findSnapshotEtag(snapshots, item.addressBookId, item.contactId)
      })
    ).unwrap()
  }
}

export async function executeGroupMerge({
  dispatch,
  userId,
  group,
  books,
  refreshGroup
}: ExecuteGroupMergeParams): Promise<MergedContactTarget> {
  const snapshots = await readGroupSnapshots(group, books, refreshGroup)
  // A dismissal may have been saved since the scan, including on another client.
  if (dismissedDuplicatePairs(snapshots).size > 0) {
    refreshGroup(snapshots)
    throw new MergeContactError('changed')
  }

  const plan = buildMergedContactPlan(
    snapshots,
    await fetchGroupAudiences(snapshots, books)
  )
  await dispatch(
    updateContact({
      userId,
      addressBookId: plan.targetAddressBookId,
      contact: {
        ...plan.updatedContact,
        etag: findSnapshotEtag(
          snapshots,
          plan.targetAddressBookId,
          plan.updatedContact.id
        )
      }
    })
  ).unwrap()

  // A successful PUT can still be followed by a failed read-back in saveContact.
  // Confirm the target before removing any of the source copies.
  const savedTarget = await fetchEntrySnapshot(
    {
      addressBookId: plan.targetAddressBookId,
      contact: plan.updatedContact
    },
    books
  )
  if (!savedTarget) throw new MergeContactError('changed')

  await deleteMergedSources(dispatch, userId, snapshots, plan.toDelete)

  return {
    addressBookId: plan.targetAddressBookId,
    contactId: plan.updatedContact.id
  }
}

async function runQueueWorker(
  queue: DuplicateContactGroup[],
  task: (group: DuplicateContactGroup) => Promise<void>,
  failures: unknown[]
): Promise<void> {
  while (true) {
    const nextGroup = queue.shift()
    if (!nextGroup) return
    try {
      await task(nextGroup)
    } catch (reason: unknown) {
      failures.push(reason)
    }
  }
}

export async function runQueuedMerges(
  groups: DuplicateContactGroup[],
  limit: number,
  task: (group: DuplicateContactGroup) => Promise<void>
): Promise<void> {
  const queue = [...groups]
  const workerCount = Math.min(limit, queue.length)
  const failures: unknown[] = []
  await Promise.all(
    Array.from({ length: workerCount }, () =>
      runQueueWorker(queue, task, failures)
    )
  )
  if (failures.length) {
    throw new AggregateError(failures)
  }
}
