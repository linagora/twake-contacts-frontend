import type { Locator, Page } from '@playwright/test'

/**
 * The intents page of the app (`/intents`, apps/intents): the frame another app of the
 * Workplace shows for a cozy-stack intent. Opened on its own, it only says why it cannot
 * serve an intent: the stack of the suite has no cozy-stack to start one.
 */
export class IntentsPage {
  readonly page: Page
  readonly heading: Locator
  readonly description: Locator

  constructor(page: Page) {
    this.page = page
    this.heading = page.getByRole('main').getByRole('heading', { level: 1 })
    this.description = page.getByRole('main').getByRole('paragraph')
  }

  /** Opens `path`, `/intents` by default */
  async open(path = '/intents'): Promise<void> {
    await this.page.goto(path)
  }
}
