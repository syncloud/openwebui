import { test, expect } from '../fixtures'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { adminUser, signIn, openUserMenu, openAdminPanel, adminPanelItem } from '../helpers/openwebui'
import { createUser } from '../helpers/users'
import { ssh } from '../helpers/ssh'
import { shoot } from '../helpers/screenshot'

const __dirname = dirname(fileURLToPath(import.meta.url))

const REGULAR_USER = 'regularuser'
const REGULAR_PASSWORD = 'Repr0duce!Bug-2026-Strong'
const RESTORED_USER = 'restoreduser'
const RESTORED_PASSWORD = 'Rest0red!Account-2026-Strong'
const NO_EMAIL_USER = 'noemailuser'
const NO_EMAIL_PASSWORD = 'N0Email!Account-2026-Strong'
const PYTHON = '/snap/openwebui/current/openwebui/bin/python'
const DB = '/var/snap/openwebui/current/webui.db'

test.describe.configure({ mode: 'serial' })

test('admin signs in, uploads an epub and opens the admin panel', async ({ page }) => {
  const admin = adminUser()

  await test.step('sign in', async () => {
    await signIn(page, admin.user, admin.password)
    await shoot(page, 'admin-home')
  })

  await test.step('upload epub', async () => {
    await page.locator('input[type="file"]').first().setInputFiles(join(__dirname, '..', 'data', 'test.epub'))
    await expect(page.getByText('test.epub', { exact: true }).first()).toBeVisible()
    await expect(page.locator('.spinner_ajPY').filter({ visible: true })).toHaveCount(0)
    await expect(page.locator('[data-type="error"]')).toHaveCount(0)
    await expect(page.locator('[data-type="warning"]')).toHaveCount(0)
    await shoot(page, 'admin-epub-uploaded')
  })

  await test.step('admin panel', async () => {
    await openAdminPanel(page)
    await shoot(page, 'admin-panel')
  })
})

test('regular user signs in without admin rights', async ({ browser }) => {
  createUser(REGULAR_USER, REGULAR_PASSWORD)
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  const page = await context.newPage()
  try {
    await signIn(page, REGULAR_USER, REGULAR_PASSWORD)
    await shoot(page, 'regular-user-home')
    await openUserMenu(page)
    await expect(adminPanelItem(page)).toHaveCount(0)
    await shoot(page, 'regular-user-menu')
  } finally {
    await context.close()
  }
})

test('restored account signs in when the identity provider gives it a new id', async ({ browser }) => {
  createUser(RESTORED_USER, RESTORED_PASSWORD)
  const signInOnce = async () => {
    const context = await browser.newContext({ ignoreHTTPSErrors: true })
    const page = await context.newPage()
    try {
      await signIn(page, RESTORED_USER, RESTORED_PASSWORD)
    } finally {
      await context.close()
    }
  }
  const storedSub = () => ssh(`${PYTHON} -c "import json, sqlite3; print('sub', json.loads(sqlite3.connect('${DB}').execute('select oauth from user where email like ?', ('${RESTORED_USER}@%',)).fetchone()[0])['oidc']['sub'])"`)

  await signInOnce()
  const restored = ssh(`${PYTHON} -c "import json, sqlite3; db = sqlite3.connect('${DB}'); n = db.execute('update user set oauth = ? where email like ?', (json.dumps({'oidc': {'sub': 'restored-from-another-device'}}), '${RESTORED_USER}@%')).rowcount; db.commit(); print('restored', n)"`)
  expect(restored).toContain('restored 1')
  expect(storedSub()).toContain('sub restored-from-another-device')

  await signInOnce()
  expect(storedSub()).not.toContain('sub restored-from-another-device')
})

test('user without an email signs in through the email fallback', async ({ browser }) => {
  createUser(NO_EMAIL_USER, NO_EMAIL_PASSWORD)
  ssh(`printf 'dn: cn=${NO_EMAIL_USER},ou=users,dc=syncloud,dc=org\\nchangetype: modify\\ndelete: mail\\n' > /tmp/${NO_EMAIL_USER}.ldif && /snap/platform/current/openldap/bin/ldapadd.sh -x -w syncloud -D dc=syncloud,dc=org -f /tmp/${NO_EMAIL_USER}.ldif`)
  const context = await browser.newContext({ ignoreHTTPSErrors: true })
  const page = await context.newPage()
  try {
    await signIn(page, NO_EMAIL_USER, NO_EMAIL_PASSWORD)
  } finally {
    await context.close()
  }
  const fallback = ssh(`${PYTHON} -c "import sqlite3; print('fallback', sqlite3.connect('${DB}').execute('select count(*) from user where email like ?', ('oidc@%.local',)).fetchone()[0])"`)
  expect(fallback).toContain('fallback 1')
})
