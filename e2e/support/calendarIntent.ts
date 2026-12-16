import { expect, type Page } from '@playwright/test'
import { env } from './env'

const intentId = 'calendar-create'
const serviceUrl = 'https://calendar.e2e.local/intents/calendar-create'
const cors = {
  'access-control-allow-origin': env.baseUrl,
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'POST, OPTIONS'
}

// Stand in for the workplace token exchange, intent API and Calendar frame.
export async function mockCalendarIntent(page: Page): Promise<void> {
  await page.route('https://*.e2e.local/auth/token_exchange', async route => {
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors })
      return
    }
    await route.fulfill({
      headers: cors,
      json: {
        access_token: 'workplace-access-token',
        refresh_token: 'workplace-refresh-token',
        client_id: 'contacts',
        client_secret: 'test-secret'
      }
    })
  })
  await page.route(
    /^https:\/\/[^/]+\.e2e\.local\/intents\?force_session_id=true$/,
    async route => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({ status: 204, headers: cors })
        return
      }
      expect(route.request().postDataJSON()).toMatchObject({
        data: {
          type: 'io.cozy.intents',
          attributes: { action: 'CREATE', type: 'io.cozy.calendar.events' }
        }
      })
      await route.fulfill({
        headers: cors,
        json: {
          data: {
            id: intentId,
            attributes: {
              client: env.baseUrl,
              services: [{ href: serviceUrl }]
            }
          }
        }
      })
    }
  )
  await page.route(serviceUrl, route =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>
      <output></output><button>Cancel</button>
      <script>
        const reply = (action, data) => parent.postMessage(
          { type: 'intent-${intentId}:' + action, ...data }, ${JSON.stringify(env.baseUrl)}
        )
        addEventListener('message', event => {
          document.querySelector('output').textContent = event.data.attendees.join(',')
          reply('resize', { dimensions: { width: 570, height: 200 } })
          reply('hideCross')
          reply('readyToUse')
        }, { once: true })
        document.querySelector('button').onclick = () => reply('cancel')
        reply('ready')
      </script>`
    })
  )
}

export async function expectCalendarIntent(
  page: Page,
  attendee: string
): Promise<void> {
  const dialog = page.getByRole('dialog', { name: 'Create', exact: true })
  const service = dialog.frameLocator('iframe[title="Create"]')
  await expect(service.getByText(attendee, { exact: true })).toBeVisible()
  await service.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
}
