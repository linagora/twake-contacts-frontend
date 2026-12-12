import type { Breadcrumb, ErrorEvent } from '@sentry/react'
import { describe, expect, it } from 'vitest'
import { scrubBreadcrumb, scrubEvent, scrubText, scrubUrl } from './sentryScrub'

const SIDE = 'https://side.example.com'
const CARD_URL = `${SIDE}/dav/addressbooks/user-42/book-7/jean.dupont%40example.com.vcf`
const IMPORT_URL = `${SIDE}/api/files?mimetype=text%2Fvcard&name=Jean%20Dupont.vcf&size=120`
const HTTP_ERROR_MESSAGE = `Request failed with status code 404 Not Found: GET ${CARD_URL}`

const IDENTIFIERS = [
  'user-42',
  'book-7',
  'jean.dupont',
  'example.com.vcf',
  'Jean',
  'Dupont',
  'contact-9'
]

function expectNoIdentifier(serialized: string): void {
  IDENTIFIERS.forEach(identifier =>
    expect(serialized).not.toContain(identifier)
  )
}

describe('scrubUrl', () => {
  it('replaces the user, book and card of a DAV card URL', () => {
    expect(scrubUrl(CARD_URL)).toBe(
      `${SIDE}/dav/addressbooks/:userId/:bookId/:cardId.vcf`
    )
  })

  it('replaces the user and book of DAV collection URLs', () => {
    expect(scrubUrl('dav/addressbooks/user-42/book-7.json')).toBe(
      'dav/addressbooks/:userId/:bookId.json'
    )
    expect(scrubUrl('dav/addressbooks/user-42.json')).toBe(
      'dav/addressbooks/:userId.json'
    )
    expect(scrubUrl(`${SIDE}/dav/contacts/user-42.json?limit=20`)).toBe(
      `${SIDE}/dav/contacts/:userId.json`
    )
  })

  it('drops the query string of the import URL', () => {
    expect(scrubUrl(IMPORT_URL)).toBe(`${SIDE}/api/files`)
  })

  it('replaces the user of an entity lookup URL', () => {
    expect(scrubUrl(`${SIDE}/api/entity/user-42`)).toBe(
      `${SIDE}/api/entity/:userId`
    )
    expect(scrubUrl('api/entity/user-42')).toBe('api/entity/:userId')
  })

  it('rewrites a page URL to its route pattern', () => {
    expect(
      scrubUrl('https://contacts.example.com/contacts/book-7/contact-9#top')
    ).toBe('https://contacts.example.com/contacts/:addressBookId/:contactId')
    expect(scrubUrl('/contacts/book-7/contact-9/edit')).toBe(
      '/contacts/:addressBookId/:contactId/edit'
    )
    expect(scrubUrl('/contacts/new/book-7')).toBe(
      '/contacts/new/:addressBookId'
    )
    expect(scrubUrl('/contacts/merge')).toBe('/contacts/merge')
  })
})

describe('scrubText', () => {
  it('scrubs the URL embedded in a ky HTTPError message', () => {
    expect(scrubText(HTTP_ERROR_MESSAGE)).toBe(
      `Request failed with status code 404 Not Found: GET ${SIDE}/dav/addressbooks/:userId/:bookId/:cardId.vcf`
    )
  })

  it('scrubs the entity lookup URL embedded in an error message', () => {
    expect(
      scrubText(
        `Request failed with status code 500: GET ${SIDE}/api/entity/user-42`
      )
    ).toBe(
      `Request failed with status code 500: GET ${SIDE}/api/entity/:userId`
    )
  })

  it('replaces email addresses', () => {
    expect(scrubText('No card for jean.dupont@example.com')).toBe(
      'No card for [email]'
    )
  })

  it('replaces percent-encoded email addresses', () => {
    expect(scrubText('card jean.dupont%40example.com.vcf missing')).toBe(
      'card [email] missing'
    )
  })

  it('replaces the email address following an @ without domain', () => {
    expect(scrubText('a@b@jean.dupont.fr')).toBe('a@[email]')
  })

  it('drops a query string embedded in free text', () => {
    expect(scrubText('GET files?name=Jean.vcf?x failed')).toBe(
      'GET files failed'
    )
  })

  it('keeps a question mark not followed by a parameter', () => {
    expect(scrubText('Import failed: what?? really?')).toBe(
      'Import failed: what?? really?'
    )
  })

  it('keeps a message without identifier as is', () => {
    expect(scrubText('Import failed: what?')).toBe('Import failed: what?')
  })

  describe('scrubs long inputs in linear time', () => {
    const LENGTH = 100_000
    const MAX_DURATION_MS = 500

    function expectFastScrub(text: string): void {
      const start = performance.now()
      scrubText(text)
      expect(performance.now() - start).toBeLessThan(MAX_DURATION_MS)
    }

    it('on a long run of word characters without @', () => {
      expectFastScrub('a'.repeat(LENGTH))
    })

    it('on a long run of encoded @ without domain dot', () => {
      expectFastScrub('a%40'.repeat(LENGTH / 4))
    })

    it('on a long run of question marks without =', () => {
      expectFastScrub('?'.repeat(LENGTH))
    })

    it('on a long query string with many =', () => {
      expectFastScrub(`?${'a='.repeat(LENGTH / 2)}`)
    })
  })
})

describe('scrubBreadcrumb', () => {
  it('scrubs the URL of a fetch breadcrumb', () => {
    const breadcrumb: Breadcrumb = {
      category: 'fetch',
      data: { method: 'POST', url: IMPORT_URL, status_code: 500 }
    }

    expect(scrubBreadcrumb(breadcrumb)).toEqual({
      category: 'fetch',
      message: undefined,
      data: { method: 'POST', url: `${SIDE}/api/files`, status_code: 500 }
    })
  })

  it('scrubs the URL of an xhr breadcrumb', () => {
    const scrubbed = scrubBreadcrumb({
      category: 'xhr',
      data: { method: 'GET', url: CARD_URL }
    })

    expectNoIdentifier(JSON.stringify(scrubbed))
  })

  it('rewrites the pages of a navigation breadcrumb to their pattern', () => {
    expect(
      scrubBreadcrumb({
        category: 'navigation',
        data: { from: '/contacts/book-7', to: '/contacts/book-7/contact-9' }
      }).data
    ).toEqual({
      from: '/contacts/:addressBookId',
      to: '/contacts/:addressBookId/:contactId'
    })
  })

  it('keeps only the first argument of a console breadcrumb', () => {
    expect(
      scrubBreadcrumb({
        category: 'console',
        level: 'warning',
        message: 'Failed to fetch user user-42 Error: boom',
        data: {
          arguments: ['Failed to fetch user', 'user-42', { url: CARD_URL }],
          logger: 'console'
        }
      })
    ).toEqual({
      category: 'console',
      level: 'warning',
      message: 'Failed to fetch user',
      data: { logger: 'console' }
    })
  })

  it('drops the message of a console breadcrumb whose first argument is not a string', () => {
    expect(
      scrubBreadcrumb({
        category: 'console',
        message: '[object Object]',
        data: { arguments: [{ url: CARD_URL }] }
      }).message
    ).toBeUndefined()
  })

  it('drops the attribute values of a ui breadcrumb', () => {
    expect(
      scrubBreadcrumb({
        category: 'ui.click',
        message: 'li > button[aria-label="Jean Dupont"]'
      }).message
    ).toBe('li > button[aria-label]')
  })

  it('drops an attribute value holding the other quote', () => {
    expect(
      scrubBreadcrumb({
        category: 'ui.click',
        message: `h1[aria-label="Jean O'Neil"] > span[title='Say "hi"']`
      }).message
    ).toBe('h1[aria-label] > span[title]')
  })

  it('drops a selector whose attribute value cannot be told apart', () => {
    expect(
      scrubBreadcrumb({
        category: 'ui.click',
        message: 'h1[aria-label="Jean "Jo" Dupont'
      }).message
    ).toBeUndefined()
  })
})

describe('scrubEvent', () => {
  it('leaves no identifier in an error raised on a contact page', () => {
    const event: ErrorEvent = {
      type: undefined,
      message: `Failed to fetch address book details: ${HTTP_ERROR_MESSAGE}`,
      request: {
        url: 'https://contacts.example.com/contacts/book-7/contact-9?q=Jean',
        query_string: 'q=Jean',
        headers: {
          Referer: 'https://contacts.example.com/contacts/book-7/contact-9'
        }
      },
      exception: {
        values: [{ type: 'HTTPError', value: HTTP_ERROR_MESSAGE }]
      },
      breadcrumbs: [
        { category: 'fetch', data: { url: IMPORT_URL } },
        {
          category: 'console',
          data: { arguments: ['Import failed:', 'jean.dupont@example.com'] }
        }
      ],
      extra: { arguments: ['Import failed:', { message: HTTP_ERROR_MESSAGE }] }
    }

    const scrubbed = scrubEvent(event)

    expectNoIdentifier(JSON.stringify(scrubbed))
    expect(scrubbed.request?.url).toBe(
      'https://contacts.example.com/contacts/:addressBookId/:contactId'
    )
    expect(scrubbed.exception?.values?.[0]).toEqual({
      type: 'HTTPError',
      value: `Request failed with status code 404 Not Found: GET ${SIDE}/dav/addressbooks/:userId/:bookId/:cardId.vcf`
    })
  })
})
