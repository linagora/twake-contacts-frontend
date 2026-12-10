import { toOperationError } from '@common/utils/errorUtils'
import { AppDispatch } from '@common/app/store'
import {
  BookAudience,
  isAudienceWithin,
  PRIVATE_AUDIENCE,
  toBookAudience
} from '../bookAudience'
import {
  fetchAddressBookDetails,
  fetchContactForMerge,
  fetchContactsPage
} from '../ContactsDao'
import {
  COLLECTED_ADDRESS_BOOK_ID,
  DEFAULT_ADDRESS_BOOK_ID
} from '../constants'
import { createContact, deleteContact, updateContact } from '../ContactsSlice'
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
import { denormalizeContact } from '../transformer/ContactsTransformer'

export interface MergedContactTarget {
  addressBookId: string
  contactId: string
}

interface ContactSnapshot {
  addressBookId: string
  contact: Contact
  etag: string
}

interface PendingCreatedMerge {
  target: DuplicateContactEntry
  remainingSources: Set<ContactSnapshot>
  verifiedEtag?: string
}

export type PendingCreatedMerges = WeakMap<
  DuplicateContactGroup,
  PendingCreatedMerge
>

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
  entries: DuplicateContactEntry[],
  books: AddressBook[]
): Promise<Map<string, BookAudience>> {
  const bookIds = [
    ...new Set(
      entries
        .map(entry =>
          entry.addressBookId === COLLECTED_ADDRESS_BOOK_ID
            ? DEFAULT_ADDRESS_BOOK_ID
            : entry.addressBookId
        )
        .filter(id => books.some(book => book.id === id))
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

const cardContentsKey = (contact: Contact): string =>
  contactValueKey(denormalizeContact(contact)[1].map(contactValueKey).sort())

async function assertGroupAudiences(
  entries: DuplicateContactEntry[],
  books: AddressBook[],
  targetAddressBookId: string
): Promise<void> {
  const audiences = await fetchGroupAudiences(entries, books)
  const targetAudience = audiences.get(targetAddressBookId) ?? PRIVATE_AUDIENCE
  const hasWiderAudience = [...audiences.values()].some(
    audience => !isAudienceWithin(targetAudience, audience)
  )
  if (hasWiderAudience) {
    throw new MergeContactError('audience')
  }
}

// The create thunk can succeed even when its read-back failed. Verify the
// vCard on the first successful read, then require that version on retries.
function hasTargetChanged(
  pending: PendingCreatedMerge,
  savedTarget: ContactSnapshot
): boolean {
  if (pending.verifiedEtag) {
    return savedTarget.etag !== pending.verifiedEtag
  }
  return (
    cardContentsKey(savedTarget.contact) !==
    cardContentsKey(pending.target.contact)
  )
}

function hasSourceChanged(
  source: ContactSnapshot | null,
  expected: ContactSnapshot
): boolean {
  return source !== null && source.etag !== expected.etag
}

async function verifyPendingMergeSnapshots(
  books: AddressBook[],
  refreshGroup: ExecuteGroupMergeParams['refreshGroup'],
  pending: PendingCreatedMerge,
  sources: ContactSnapshot[],
  retry: boolean
): Promise<void> {
  const currentSources = retry
    ? await Promise.all(
        sources.map(source => fetchEntrySnapshot(source, books))
      )
    : sources
  const savedTarget = await fetchEntrySnapshot(pending.target, books)
  if (!savedTarget) throw new Error('Missing created merge target')

  const targetChanged = hasTargetChanged(pending, savedTarget)
  const sourcesChanged = currentSources.some((source, index) =>
    hasSourceChanged(source, sources[index])
  )
  if (targetChanged || sourcesChanged) {
    refreshGroup([
      savedTarget,
      ...currentSources.filter(source => source !== null)
    ])
    throw new MergeContactError('changed')
  }
  pending.verifiedEtag = savedTarget.etag
}

async function deleteRemainingSources(
  dispatch: AppDispatch,
  userId: string,
  remainingSources: Set<ContactSnapshot>
): Promise<void> {
  for (const source of remainingSources) {
    await dispatch(
      deleteContact({
        userId,
        addressBookId: source.addressBookId,
        contactId: source.contact.id,
        etag: source.etag,
        ignoreNotFound: true
      })
    ).unwrap()
    remainingSources.delete(source)
  }
}

async function confirmCreatedMerge(
  { dispatch, userId, books, group, refreshGroup }: ExecuteGroupMergeParams,
  pending: PendingCreatedMerge,
  retry: boolean
): Promise<MergedContactTarget> {
  const { target, remainingSources } = pending
  const sources = [...remainingSources]
  if (retry) {
    await assertGroupAudiences(group.entries, books, target.addressBookId)
  }

  await verifyPendingMergeSnapshots(
    books,
    refreshGroup,
    pending,
    sources,
    retry
  )
  await deleteRemainingSources(dispatch, userId, remainingSources)

  return { addressBookId: target.addressBookId, contactId: target.contact.id }
}

export async function executeGroupMerge(
  params: ExecuteGroupMergeParams,
  pendingMerges: PendingCreatedMerges
): Promise<MergedContactTarget> {
  const { dispatch, userId, group, books, refreshGroup } = params
  const pending = pendingMerges.get(group)
  if (pending) {
    const target = await confirmCreatedMerge(params, pending, true)
    pendingMerges.delete(group)
    return target
  }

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
  if (plan.createTarget) {
    findGroupBook(books, plan.targetAddressBookId)
    await dispatch(
      createContact({
        userId,
        addressBookId: plan.targetAddressBookId,
        contact: plan.updatedContact
      })
    ).unwrap()
    const pending: PendingCreatedMerge = {
      target: {
        addressBookId: plan.targetAddressBookId,
        contact: plan.updatedContact
      },
      remainingSources: new Set(snapshots)
    }
    pendingMerges.set(group, pending)
    const target = await confirmCreatedMerge(params, pending, false)
    pendingMerges.delete(group)
    return target
  }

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
