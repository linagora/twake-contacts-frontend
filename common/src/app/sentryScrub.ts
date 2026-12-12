import type { Breadcrumb, ErrorEvent } from '@sentry/react'
import { matchRoutes } from 'react-router'

/**
 * Keeps whom an error concerned out of the Sentry reports: a report says what
 * failed and where in the code, never which user, book, contact, email
 * address or file.
 *
 * - page URLs become their route pattern (`/contacts/:addressBookId/:contactId`);
 * - DAV paths get placeholders for their user, book and card segments;
 * - query strings are dropped (import file name, search text);
 * - email addresses become `[email]`;
 * - `api/entity` paths get a placeholder for their user;
 * - console breadcrumbs keep their first argument only, the message of the call:
 *   producers pass identifiers as further arguments, never inside the message;
 * - click breadcrumbs lose their attribute values (`aria-label` holds contact names).
 */

/** The page routes of apps/private/src/AppRoutes.tsx, matched by React Router's ranking. */
const PAGE_ROUTES = [
  '/',
  '/callback',
  '/error',
  '/contacts',
  '/contacts/new',
  '/contacts/new/:addressBookId',
  '/contacts/merge',
  '/contacts/:addressBookId',
  '/contacts/:addressBookId/:contactId',
  '/contacts/:addressBookId/:contactId/edit'
].map(path => ({ path }))

const DAV_SEGMENT_PLACEHOLDERS = [':userId', ':bookId', ':cardId'] as const
const DAV_SEGMENT_EXTENSION = /\.(?:json|vcf)$/i
/** `addressbooks/<userId>[/<bookId>[/<card file name>]]`, with or without the dav/ prefix of the proxy. */
const ADDRESS_BOOKS_PATH = /(addressbooks)((?:\/[^/\s?#"'<>]+)+)/g
/** `dav/contacts/<userId>.json` */
const USER_CONTACTS_PATH = /(dav\/contacts)((?:\/[^/\s?#"'<>]+)+)/g
/** `api/entity/<userId>`, the lookup of the owner of a shared book. */
const ENTITY_PATH = /(api\/entity)\/[^/\s?#"'<>]+/g
/**
 * A `?` and the rest of its token; only dropped when it holds a `=` (see
 * dropQueryString). Testing for the `=` in the pattern would rescan the rest of
 * the token from every `?`, in quadratic time.
 */
const QUERY_STRING_CANDIDATE = /\?[^\s#"'<>]*/g
/**
 * Starts at the beginning of a run of local-part characters only: starting
 * inside the run would rescan it to its end from every position, in quadratic
 * time, for a long run without `@`.
 */
const EMAIL_ADDRESS = /(?<![\w.%+-])[\w.%+-]+(?:@|%40)[\w-]+(?:\.[\w-]+)+/gi
const ABSOLUTE_URL = /\bhttps?:\/\/[^\s"'<>]+/gi
const URL_ORIGIN = /^[a-z][a-z\d+.-]*:\/\/[^/?#]*/i
/** `[name="value"]`: the value ends at its own quote followed by `]`, it may contain the other quote. */
const ELEMENT_ATTRIBUTE_VALUE = /\[([\w-]+)=(["']).*?\2\]/g
const REMAINING_ATTRIBUTE_VALUE = /\[[\w-]+=/

export const EMAIL_PLACEHOLDER = '[email]'

const MAX_SCRUB_DEPTH = 10

function davSegmentPlaceholder(segment: string, index: number): string {
  const placeholder =
    DAV_SEGMENT_PLACEHOLDERS[
      Math.min(index, DAV_SEGMENT_PLACEHOLDERS.length - 1)
    ]
  const extension = DAV_SEGMENT_EXTENSION.exec(segment)?.[0] ?? ''
  return `${placeholder}${extension}`
}

function replaceDavSegments(
  _match: string,
  root: string,
  path: string
): string {
  const placeholders = path.split('/').slice(1).map(davSegmentPlaceholder)
  return [root, ...placeholders].join('/')
}

function dropQueryString(candidate: string): string {
  return candidate.includes('=') ? '' : candidate
}

function scrubIdentifiers(text: string): string {
  return text
    .replace(ADDRESS_BOOKS_PATH, replaceDavSegments)
    .replace(USER_CONTACTS_PATH, replaceDavSegments)
    .replace(ENTITY_PATH, '$1/:userId')
    .replace(QUERY_STRING_CANDIDATE, dropQueryString)
    .replace(EMAIL_ADDRESS, EMAIL_PLACEHOLDER)
}

function stripQueryAndFragment(url: string): string {
  return url.split(/[?#]/, 1)[0]
}

function toRoutePattern(url: string): string {
  const origin = URL_ORIGIN.exec(url)?.[0] ?? ''
  const pathname = url.slice(origin.length)
  const route = matchRoutes(PAGE_ROUTES, pathname)?.at(-1)?.route.path
  return route ? `${origin}${route}` : url
}

function scrubUrlToken(url: string): string {
  return toRoutePattern(stripQueryAndFragment(url))
}

/** A page or API URL, absolute or not: its route pattern or its placeholders, without query string. */
export function scrubUrl(url: string): string {
  return scrubIdentifiers(scrubUrlToken(url))
}

/** Free text (an error message, a console message) that may embed URLs and email addresses. */
export function scrubText(text: string): string {
  return scrubIdentifiers(text.replace(ABSOLUTE_URL, scrubUrlToken))
}

function scrubDeep(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') return scrubText(value)
  if (depth >= MAX_SCRUB_DEPTH || value === null || typeof value !== 'object')
    return value
  if (Array.isArray(value)) return value.map(item => scrubDeep(item, depth + 1))
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      scrubDeep(item, depth + 1)
    ])
  )
}

const URL_DATA_KEYS = new Set(['url', 'from', 'to'])

function scrubBreadcrumbData(
  data: Breadcrumb['data']
): Breadcrumb['data'] | undefined {
  if (!data) return data
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [
      key,
      URL_DATA_KEYS.has(key) && typeof value === 'string'
        ? scrubUrl(value)
        : scrubDeep(value)
    ])
  )
}

function firstArgument(breadcrumb: Breadcrumb): string | undefined {
  const args: unknown = breadcrumb.data?.arguments
  const first: unknown = Array.isArray(args) ? args[0] : breadcrumb.message
  return typeof first === 'string' ? scrubText(first) : undefined
}

function scrubConsoleBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const data = Object.fromEntries(
    Object.entries(breadcrumb.data ?? {}).filter(([key]) => key !== 'arguments')
  )
  return { ...breadcrumb, message: firstArgument(breadcrumb), data }
}

/** The selector without its attribute values, or nothing when a value could not be told apart. */
function scrubElementSelector(message: string): string | undefined {
  const selector = message.replace(ELEMENT_ATTRIBUTE_VALUE, '[$1]')
  return REMAINING_ATTRIBUTE_VALUE.test(selector) ? undefined : selector
}

function scrubMessage(breadcrumb: Breadcrumb): string | undefined {
  if (breadcrumb.message === undefined) return undefined
  const message = breadcrumb.category?.startsWith('ui.')
    ? scrubElementSelector(breadcrumb.message)
    : breadcrumb.message
  return message === undefined ? undefined : scrubText(message)
}

export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  if (breadcrumb.category === 'console')
    return scrubConsoleBreadcrumb(breadcrumb)
  return {
    ...breadcrumb,
    message: scrubMessage(breadcrumb),
    data: scrubBreadcrumbData(breadcrumb.data)
  }
}

function scrubRequest(
  request: ErrorEvent['request']
): ErrorEvent['request'] | undefined {
  if (!request) return request
  return {
    ...request,
    query_string: undefined,
    cookies: undefined,
    url: request.url && scrubUrl(request.url),
    headers:
      request.headers && (scrubDeep(request.headers) as typeof request.headers)
  }
}

function scrubException(
  exception: ErrorEvent['exception']
): ErrorEvent['exception'] | undefined {
  if (!exception?.values) return exception
  return {
    ...exception,
    values: exception.values.map(value => ({
      ...value,
      value: value.value && scrubText(value.value)
    }))
  }
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  return {
    ...event,
    message: event.message && scrubText(event.message),
    transaction: event.transaction && scrubUrl(event.transaction),
    request: scrubRequest(event.request),
    exception: scrubException(event.exception),
    breadcrumbs: event.breadcrumbs?.map(scrubBreadcrumb),
    logentry:
      event.logentry && (scrubDeep(event.logentry) as typeof event.logentry),
    extra: event.extra && (scrubDeep(event.extra) as typeof event.extra)
  }
}
