/** RFC 5321 caps an address at 254 characters. */
const MAX_EMAIL_LENGTH = 254
/** Domain labels hold no dot, so the input splits one way only and the match runs in linear time. */
const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/

/** Surrounding whitespace is ignored: it is trimmed when the contact is saved. */
export const isValidEmail = (email: string): boolean => {
  const trimmed = email.trim()
  return trimmed.length <= MAX_EMAIL_LENGTH && EMAIL_REGEX.test(trimmed)
}
