import {
  bookHref,
  bookJsonHref,
  bookJsonPath,
  bookPath,
  cardFileName,
  cardHref,
  cardIdOf,
  cardPath,
  fromServerBookId,
  toServerBookId,
  userBooksPath,
  userContactsPath
} from './davPaths'

const book = { userId: 'user-1', bookId: 'book-1' }

describe('davPaths', () => {
  it('builds the hrefs of a book and of its cards as Sabre knows them', () => {
    expect(bookHref(book)).toBe('/addressbooks/user-1/book-1')
    expect(bookJsonHref(book)).toBe('/addressbooks/user-1/book-1.json')
    expect(cardHref(book, 'card-1')).toBe(
      '/addressbooks/user-1/book-1/card-1.vcf'
    )
  })

  it('builds the paths behind the API proxy', () => {
    expect(bookPath(book)).toBe('dav/addressbooks/user-1/book-1')
    expect(bookJsonPath(book)).toBe('dav/addressbooks/user-1/book-1.json')
    expect(cardPath(book, 'card-1')).toBe(
      'dav/addressbooks/user-1/book-1/card-1.vcf'
    )
    expect(userBooksPath('user-1')).toBe('dav/addressbooks/user-1.json')
    expect(userContactsPath('user-1')).toBe('dav/contacts/user-1.json')
  })

  it.each([
    ['a slash', 'a/b', 'a%2Fb'],
    ['a space', 'a b', 'a%20b'],
    ['a percent sign', '100%', '100%25'],
    ['a question mark', 'a?b', 'a%3Fb'],
    ['a hash', 'a#b', 'a%23b']
  ])('encodes a card id holding %s', (_, cardId, encoded) => {
    expect(cardPath(book, cardId)).toBe(
      `dav/addressbooks/user-1/book-1/${encoded}.vcf`
    )
  })

  it('encodes the user and book ids', () => {
    const reserved = { userId: 'u/1 %', bookId: 'b/1 %' }

    expect(bookJsonPath(reserved)).toBe(
      'dav/addressbooks/u%2F1%20%25/b%2F1%20%25.json'
    )
    expect(cardHref(reserved, 'c')).toBe(
      '/addressbooks/u%2F1%20%25/b%2F1%20%25/c.vcf'
    )
    expect(userBooksPath('u/1')).toBe('dav/addressbooks/u%2F1.json')
    expect(userContactsPath('u/1')).toBe('dav/contacts/u%2F1.json')
  })

  it('keeps "@" and ":" as Sabre writes them', () => {
    expect(cardPath(book, 'uid@host:1')).toBe(
      'dav/addressbooks/user-1/book-1/uid@host:1.vcf'
    )
  })

  it.each([
    ['u1.vcf', 'u1'],
    ['x.vcfy.vcf', 'x.vcfy'],
    ['x.VCF', 'x.VCF/'],
    ['abc', 'abc/'],
    ['abc/', 'abc//'],
    ['.vcf', '.vcf/'],
    ['/.vcf', '/.vcf/'],
    ['a/.vcf', 'a/.vcf/'],
    ['./.vcf', './.vcf/'],
    ['a/b.vcf', 'a/b'],
    ['', '']
  ])('round trips the card file name %s through its id', (fileName, id) => {
    expect(cardIdOf(fileName)).toBe(id)
    if (fileName) expect(cardFileName(id)).toBe(fileName)
  })

  it.each([
    ['/.vcf', '%2F.vcf'],
    ['a/.vcf', 'a%2F.vcf'],
    ['./.vcf', '.%2F.vcf'],
    ['.vcf', '.vcf']
  ])(
    'addresses the card named %s by its own file name (#678)',
    (fileName, encoded) => {
      expect(cardPath(book, cardIdOf(fileName))).toBe(
        `dav/addressbooks/user-1/book-1/${encoded}`
      )
    }
  )

  it.each([[''], ['/']])(
    'refuses to address the id "%s", which would reach the book (#678)',
    id => {
      expect(() => cardFileName(id)).toThrow()
      expect(() => cardPath(book, id)).toThrow()
    }
  )

  it('addresses a card whose file name does not end in ".vcf" by it (#623)', () => {
    expect(cardPath(book, cardIdOf('x.VCF'))).toBe(
      'dav/addressbooks/user-1/book-1/x.VCF'
    )
    expect(cardHref(book, cardIdOf('a b'))).toBe(
      '/addressbooks/user-1/book-1/a%20b'
    )
  })

  it.each([['.'], ['..']])('gives no id to a card named %s', fileName => {
    expect(cardIdOf(fileName)).toBe('')
  })

  it.each([['./'], ['../']])(
    'refuses to address the id %s, which would reach another resource',
    id => {
      expect(() => cardPath(book, id)).toThrow()
      expect(() => cardHref(book, id)).toThrow()
    }
  )

  it.each([[''], ['.'], ['..']])(
    'refuses to address a book with the id "%s", which would reach another resource',
    bookId => {
      const dotBook = { userId: 'user-1', bookId }
      expect(() => bookHref(dotBook)).toThrow()
      expect(() => bookPath(dotBook)).toThrow()
      expect(() => bookJsonPath(dotBook)).toThrow()
      expect(() => cardPath(dotBook, 'contacts')).toThrow()
    }
  )

  it('still addresses a book named "..x"', () => {
    expect(bookPath({ userId: 'user-1', bookId: '..x' })).toBe(
      'dav/addressbooks/user-1/..x'
    )
  })

  it('still addresses a card named "..vcf"', () => {
    expect(cardPath(book, cardIdOf('..vcf'))).toBe(
      'dav/addressbooks/user-1/book-1/..vcf'
    )
  })

  it('maps the domain book between its store and server ids', () => {
    expect(toServerBookId('dab')).toBe('domain-members')
    expect(toServerBookId('book-1')).toBe('book-1')
    expect(fromServerBookId('domain-members')).toBe('dab')
    expect(fromServerBookId('book-1')).toBe('book-1')
  })
})
