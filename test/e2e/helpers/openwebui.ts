import { Page, Locator, expect } from '@playwright/test'
import { env } from './env'

export const FOLDER = 'upgrade-folder'

export function adminUser(): { user: string; password: string } {
  return { user: env('PLAYWRIGHT_DEVICE_USER'), password: env('PLAYWRIGHT_DEVICE_PASSWORD') }
}

function userMenuButton(page: Page): Locator {
  return page.locator('img[aria-label="Open User Profile Menu"]').filter({ visible: true }).first()
}

export async function signIn(page: Page, user: string, password: string): Promise<void> {
  await page.goto('/')
  const getStarted = page.getByRole('button', { name: 'Get started' })
  const authelia = page.getByRole('button', { name: 'Continue with Authelia' })
  await expect(getStarted.or(authelia).first()).toBeVisible()
  if (await getStarted.isVisible()) {
    await getStarted.click()
  }
  await expect(authelia).toBeVisible()
  await authelia.click()

  const usernameField = page.locator('#username-textfield')
  await expect(usernameField).toBeVisible()
  await usernameField.fill(user)
  await page.locator('#password-textfield').fill(password)
  await page.locator('#sign-in-button').click()

  const menu = userMenuButton(page)
  const skipPasskey = page.getByTestId('passkey-skip').or(page.getByRole('button', { name: 'Not now' })).first()
  const consent = page.locator('#openid-consent-accept')
  await expect.poll(async () => {
    if (await menu.isVisible()) {
      return 'app'
    }
    if (await skipPasskey.isVisible() && await skipPasskey.isEnabled({ timeout: 1_000 }).catch(() => false)) {
      await skipPasskey.click({ timeout: 5_000 }).catch(() => {})
    } else if (await consent.isVisible() && await consent.isEnabled({ timeout: 1_000 }).catch(() => false)) {
      await consent.click({ timeout: 5_000 }).catch(() => {})
    }
    return page.url()
  }, { timeout: 120_000, intervals: [1_000] }).toBe('app')
  await dismissSplashes(page)
  await expect(menu).toBeVisible()
}

export async function dismissSplashes(page: Page): Promise<void> {
  const letsGo = page.getByRole('button', { name: /Okay, Let's Go!?/i })
  const shown = await letsGo.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true).catch(() => false)
  if (shown) {
    await letsGo.click()
    await expect(letsGo).toBeHidden()
  }
}

export async function openUserMenu(page: Page): Promise<void> {
  await userMenuButton(page).click()
  await expect(page.getByRole('menuitem').filter({ hasText: 'Sign Out' }).or(page.getByText('Sign Out')).first()).toBeVisible()
}

export function adminPanelItem(page: Page): Locator {
  return page.getByRole('menuitem', { name: 'Admin Panel' })
}

export async function openAdminPanel(page: Page): Promise<void> {
  await openUserMenu(page)
  await adminPanelItem(page).click()
  await expect(page).toHaveURL(/\/admin/)
  await expect(page).toHaveTitle(/Admin Panel/)
}

export function folder(page: Page): Locator {
  return page.getByText(FOLDER, { exact: true }).filter({ visible: true }).first()
}

export async function openSidebar(page: Page): Promise<void> {
  const close = page.getByRole('button', { name: 'Close Sidebar' }).filter({ visible: true })
  if (await close.count() > 0) {
    return
  }
  await page.getByRole('button', { name: /^Open Sidebar/ }).filter({ visible: true }).first().click()
  await expect(close.first()).toBeVisible()
}

export async function expandFolders(page: Page): Promise<void> {
  await openSidebar(page)
  const header = page.getByRole('button', { name: 'Folders', exact: true })
  await expect(header).toBeVisible()
  if ((await header.getAttribute('aria-expanded')) !== 'true') {
    await header.click()
  }
  await expect(header).toHaveAttribute('aria-expanded', 'true')
}

export async function createFolder(page: Page): Promise<void> {
  await expandFolders(page)
  if (await folder(page).isVisible()) {
    return
  }
  await page.getByRole('button', { name: 'New Folder' }).click()
  const name = page.getByPlaceholder('Enter folder name')
  await expect(name).toBeVisible()
  await name.fill(FOLDER)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(folder(page)).toBeVisible()
}
