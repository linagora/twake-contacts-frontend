import { isValidEmail } from './validation'

describe('isValidEmail', () => {
  it('accepts a valid email', () => {
    expect(isValidEmail('a@example.com')).toBe(true)
  })

  it('ignores surrounding whitespace', () => {
    expect(isValidEmail(' a@example.com ')).toBe(true)
  })

  it('rejects whitespace inside the email', () => {
    expect(isValidEmail('a b@example.com')).toBe(false)
  })

  it('rejects an email without domain', () => {
    expect(isValidEmail('a@example')).toBe(false)
  })

  it('accepts a domain with several labels', () => {
    expect(isValidEmail('a.b@mail.example.co.uk')).toBe(true)
  })

  it('rejects an empty domain label', () => {
    expect(isValidEmail('a@b..c')).toBe(false)
    expect(isValidEmail('a@.b.c')).toBe(false)
    expect(isValidEmail('a@b.c.')).toBe(false)
  })

  it('accepts an email of 254 characters', () => {
    const email = 'a'.repeat(242) + '@example.com'
    expect(email).toHaveLength(254)
    expect(isValidEmail(email)).toBe(true)
  })

  it('rejects an email longer than 254 characters', () => {
    const email = 'a'.repeat(243) + '@example.com'
    expect(email).toHaveLength(255)
    expect(isValidEmail(email)).toBe(false)
  })

  it('rejects a crafted long value quickly', () => {
    const crafted = 'a@' + '.'.repeat(50_000) + '@'
    const start = performance.now()
    expect(isValidEmail(crafted)).toBe(false)
    expect(performance.now() - start).toBeLessThan(100)
  })

  it('rejects a crafted value under the length cap quickly', () => {
    const crafted = 'a@' + 'b.'.repeat(120) + '@'
    const start = performance.now()
    expect(isValidEmail(crafted)).toBe(false)
    expect(performance.now() - start).toBeLessThan(100)
  })
})
