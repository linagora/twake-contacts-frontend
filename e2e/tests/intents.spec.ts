import { IntentsPage } from '../pages'
import { expect, test } from '../support/fixtures'

// The intent itself (CREATE io.cozy.contacts, docs/intents.md) runs in the frame of another
// app, with a cozy-stack that the stack of the suite does not have: these cases cover what
// the image serves under /intents.
test.describe('INTENT intents page', () => {
  test('INTENT-01 the intents page, not the app, answers under /intents', async ({
    page
  }) => {
    const intents = new IntentsPage(page)

    for (const path of ['/intents', '/intents/', '/intents/unknown']) {
      await intents.open(path)

      await expect(page).toHaveURL(path)
      await expect(intents.heading).toHaveText(
        'Twake Contacts is not available here'
      )
      await expect(intents.description).toHaveText(
        'Open Twake Contacts to create the contact.'
      )
      await expect(page.getByRole('navigation')).toHaveCount(0)
    }
  })

  test('INTENT-02 the callback of the intents page with no sign-in pending', async ({
    page
  }) => {
    const intents = new IntentsPage(page)

    await intents.open('/intents/callback')

    await expect(page).toHaveURL('/intents/callback')
    await expect(intents.heading).toHaveText(
      'Twake Contacts is not available here'
    )
  })

  test('INTENT-03 any page may frame /intents, only the app frames the rest', async ({
    page
  }) => {
    // From the browser, which alone resolves the host of the app to its container, and
    // without loading the app, which would leave for the SSO
    await new IntentsPage(page).open()
    const frameAncestors = async (path: string): Promise<string> => {
      const csp = await page.evaluate(async url => {
        const response = await fetch(url)
        return response.ok
          ? (response.headers.get('content-security-policy') ?? '')
          : null
      }, path)
      expect(csp, `answer of ${path}`).not.toBeNull()
      return /frame-ancestors [^;]*/.exec(csp ?? '')?.[0] ?? ''
    }

    expect(await frameAncestors('/intents?intent=abc')).toBe(
      'frame-ancestors *'
    )
    expect(await frameAncestors('/intents/callback')).toBe('frame-ancestors *')
    expect(await frameAncestors('/contacts')).toBe("frame-ancestors 'self'")
    expect(await frameAncestors('/intentsfoo')).toBe("frame-ancestors 'self'")
  })
})
