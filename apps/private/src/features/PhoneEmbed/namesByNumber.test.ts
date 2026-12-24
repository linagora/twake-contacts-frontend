import type {
  Contact,
  ContactEntry
} from '@common/features/Contacts/contactsTypes'
import { createNameFinder, toE164 } from './namesByNumber'

const entry = (
  displayName: string,
  numbers: string[],
  fields: Partial<Contact> = {}
): ContactEntry => ({
  addressBookId: 'dab',
  contact: {
    id: `card-of-${displayName}`,
    displayName,
    emails: [],
    phones: numbers.map(value => ({ type: null, value })),
    ...fields
  }
})

const pagesOf =
  (...pages: ContactEntry[][]) =>
  (
    after: string | null
  ): Promise<{ entries: ContactEntry[]; next: string | null }> => {
    const index = Number(after ?? 0)
    return Promise.resolve({
      entries: pages[index],
      next: index + 1 < pages.length ? String(index + 1) : null
    })
  }

describe('toE164', () => {
  it.each([
    ['+33612345678'],
    ['+33 6 12 34 56 78'],
    ['+33 (0)6 12 34 56 78'],
    ['+33 06 12 34 56 78'],
    ['0033 06 12 34 56 78'],
    ['0033612345678'],
    ['06 12 34 56 78'],
    ['06.12.34.56.78'],
    ['06/12/34/56/78'],
    ['(0)6 12 34 56 78'],
    ['+33 6\u201112\u201134\u201156\u201178'],
    ['\u202a+33 6 12 34 56 78\u202c'],
    ['tel:+33-6-12-34-56-78']
  ])('reads %s as +33612345678', value => {
    expect(toE164(value)).toBe('+33612345678')
  })

  it('keeps the country of an international number', () => {
    expect(toE164('+1 (415) 555-0100')).toBe('+14155550100')
  })

  it.each([
    '102',
    '',
    '06 12',
    'call me',
    '+33612345678 ext. 4',
    '+0612345678'
  ])('does not read %j as a number', value => {
    expect(toE164(value)).toBeNull()
  })
})

describe('createNameFinder', () => {
  it('finds a contact of any page, however its number is written', async () => {
    const find = createNameFinder(
      pagesOf(
        [entry('Alice', ['+33123456789'])],
        [entry('Bob', ['0612345678'])]
      )
    )

    expect(await find('+33612345678')).toBe('Bob')
  })

  it('names nobody when no contact has the number', async () => {
    const find = createNameFinder(pagesOf([entry('Alice', ['+33123456789'])]))

    expect(await find('+33612345678')).toBeNull()
  })

  it('names nobody when contacts with different names share the number', async () => {
    const find = createNameFinder(
      pagesOf(
        [entry('Alice', ['0612345678'])],
        [entry('Bob', ['+33612345678'])],
        [entry('Alice', ['0612345678'])]
      )
    )

    expect(await find('+33612345678')).toBeNull()
  })

  it('names a contact copied to several books', async () => {
    const find = createNameFinder(
      pagesOf([
        entry('Alice', ['0612345678']),
        entry('Alice', ['+33612345678'])
      ])
    )

    expect(await find('+33612345678')).toBe('Alice')
  })

  it('does not give the file name of a card without a name', async () => {
    const nameless = entry('3f2a9c1e', ['0612345678', '0123456789'], {
      unnamed: true
    })
    const find = createNameFinder(
      pagesOf([nameless, entry('Bob', ['0612345678'])])
    )

    expect(await find('+33123456789')).toBeNull()
    // Two contacts have this one
    expect(await find('+33612345678')).toBeNull()
  })

  it('names a contact whose card file has the same name', async () => {
    const find = createNameFinder(
      pagesOf([entry('Alice', ['0612345678'], { id: 'Alice' })])
    )

    expect(await find('+33612345678')).toBe('Alice')
  })

  it('never answers an extension', async () => {
    const readPage = vi.fn(pagesOf([entry('Alice', ['102'])]))

    expect(await createNameFinder(readPage)('102')).toBeNull()
    expect(readPage).not.toHaveBeenCalled()
  })

  it('reads the contacts once for several questions', async () => {
    const readPage = vi.fn(pagesOf([entry('Alice', ['0612345678'])]))
    const find = createNameFinder(readPage)

    await Promise.all([find('+33612345678'), find('+33123456789')])
    await find('+33612345678')

    expect(readPage).toHaveBeenCalledTimes(1)
  })

  it('reads them again after a failure', async () => {
    const readPage = vi
      .fn(pagesOf([entry('Alice', ['0612345678'])]))
      .mockRejectedValueOnce(new Error('offline'))
    const find = createNameFinder(readPage)

    await expect(find('+33612345678')).rejects.toThrow('offline')
    expect(await find('+33612345678')).toBe('Alice')
  })

  it('stops on a cursor that does not move', async () => {
    const readPage = vi.fn(() =>
      Promise.resolve({ entries: [entry('Alice', ['0612345678'])], next: 'a' })
    )

    expect(await createNameFinder(readPage)('+33612345678')).toBe('Alice')
    expect(readPage).toHaveBeenCalledTimes(2)
  })
})
