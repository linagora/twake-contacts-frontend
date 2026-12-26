import { encodeDavSegment } from '@linagora/twake-utils'
import { DOMAIN_ADDRESS_BOOK_ID } from '@common/features/Contacts/constants'

/**
 * The single place where the paths of esn-sabre's CardDAV resources are built.
 *
 * Every segment coming from data (user, domain, book or card id) goes through
 * encodeDavSegment, so that an id holding "/", "?", "#", "%" or a space cannot
 * change the resource the request reaches.
 *
 * Two flavours of each path:
 * - href: the path as Sabre knows it (`/addressbooks/...`), used where Sabre
 *   resolves it itself (Destination header, subscription source);
 * - path: the href behind the API proxy (`dav/addressbooks/...`), handed to ky.
 */

export interface DavBookRef {
  /** The owner of the book: a user id, or a domain id for the domain book. */
  userId: string
  /** The id of the book as the server names it, see toServerBookId. */
  bookId: string
}

const DAV_PROXY_PREFIX = 'dav'

/** The domain book is stored as dab, while Sabre lists its contacts in domain-members. */
const STORE_DOMAIN_BOOK_ID = DOMAIN_ADDRESS_BOOK_ID
const SERVER_DOMAIN_MEMBERS_ID = 'domain-members'

export function toServerBookId(bookId: string): string {
  return bookId === STORE_DOMAIN_BOOK_ID ? SERVER_DOMAIN_MEMBERS_ID : bookId
}

export function fromServerBookId(bookId: string): string {
  return bookId === SERVER_DOMAIN_MEMBERS_ID ? STORE_DOMAIN_BOOK_ID : bookId
}

const proxied = (href: string): string => `${DAV_PROXY_PREFIX}${href}`

/**
 * "." and ".." are removed when a URL is resolved: a book or a card named so
 * would be addressed as another resource (its parent, or a sibling).
 */
const DOT_SEGMENTS = new Set(['.', '..'])

/**
 * Whether a decoded name can be a whole segment of a DAV path: an empty name,
 * "." or ".." would address the parent collection or one of its siblings.
 */
export function isAddressableSegment(name: string): boolean {
  return name !== '' && !DOT_SEGMENTS.has(name)
}

/**
 * `/addressbooks/<userId>/<bookId>`. Throws for a book no request can address
 * (empty id, "." or ".."), so that no call reaches the home of the books or
 * another book.
 */
export function bookHref({ userId, bookId }: DavBookRef): string {
  if (!isAddressableSegment(bookId)) {
    throw new Error(`No address book can be addressed by the id "${bookId}"`)
  }
  return `/addressbooks/${encodeDavSegment(userId)}/${encodeDavSegment(bookId)}`
}

/** `/addressbooks/<userId>/<bookId>.json` */
export function bookJsonHref(book: DavBookRef): string {
  return `${bookHref(book)}.json`
}

const CARD_EXTENSION = '.vcf'

/**
 * Ends the id of a card kept under its verbatim file name. A decoded file name
 * may hold a "/" (href `a%2F.vcf`), so cardIdOf only strips ".vcf" when what
 * is left does not end with this mark.
 */
const VERBATIM_FILE_NAME_MARK = '/'

/**
 * The id of a card from its decoded file name: `<id>.vcf` for the cards of
 * this app and most clients, the file name itself otherwise (`x.VCF`, `abc`),
 * marked so that the card is addressed back under that very name (CardDAV
 * resource names are case-sensitive: `x.VCF` is not `x.vcf`). A name whose
 * stem would be empty or end with the mark (`.vcf`, `/.vcf`, `a/.vcf`) is kept
 * verbatim too, so that cardFileName gives it back. A card named "." or ".."
 * has no id: no request can address it.
 */
export function cardIdOf(fileName: string): string {
  if (!isAddressableSegment(fileName)) return ''
  const stem = fileName.slice(0, -CARD_EXTENSION.length)
  return fileName.endsWith(CARD_EXTENSION) && isPlainStem(stem)
    ? stem
    : `${fileName}${VERBATIM_FILE_NAME_MARK}`
}

const isPlainStem = (stem: string): boolean =>
  stem !== '' && !stem.endsWith(VERBATIM_FILE_NAME_MARK)

/**
 * The decoded file name of a card from its id, see cardIdOf. Throws for the
 * empty id (a card with no id) and for a name no request can address (empty,
 * "." or ".."), so that no call reaches the book or another resource.
 */
export function cardFileName(cardId: string): string {
  if (cardId === '') throw new Error('No card can be addressed without an id')
  const fileName = cardId.endsWith(VERBATIM_FILE_NAME_MARK)
    ? cardId.slice(0, -VERBATIM_FILE_NAME_MARK.length)
    : `${cardId}${CARD_EXTENSION}`
  if (!isAddressableSegment(fileName)) {
    throw new Error(`No card can be addressed by the name "${fileName}"`)
  }
  return fileName
}

/** `/addressbooks/<userId>/<bookId>/<cardFileName>`, `<cardId>.vcf` mostly */
export function cardHref(book: DavBookRef, cardId: string): string {
  return `${bookHref(book)}/${encodeDavSegment(cardFileName(cardId))}`
}

/** `dav/addressbooks/<userId>/<bookId>` */
export function bookPath(book: DavBookRef): string {
  return proxied(bookHref(book))
}

/** `dav/addressbooks/<userId>/<bookId>.json` */
export function bookJsonPath(book: DavBookRef): string {
  return proxied(bookJsonHref(book))
}

/** `dav/addressbooks/<userId>/<bookId>/<cardFileName>`, see cardHref */
export function cardPath(book: DavBookRef, cardId: string): string {
  return proxied(cardHref(book, cardId))
}

/** `dav/addressbooks/<userId>.json`: the books of a user (home collection). */
export function userBooksPath(userId: string): string {
  return proxied(`/addressbooks/${encodeDavSegment(userId)}.json`)
}

/** `dav/contacts/<userId>.json`: the contacts of every book of a user. */
export function userContactsPath(userId: string): string {
  return proxied(`/contacts/${encodeDavSegment(userId)}.json`)
}
