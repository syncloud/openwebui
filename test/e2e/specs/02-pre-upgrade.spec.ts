import { test } from '../fixtures'
import { adminUser, signIn, createFolder } from '../helpers/openwebui'
import { shoot } from '../helpers/screenshot'

test('create a folder before upgrade', async ({ page }) => {
  const admin = adminUser()
  await signIn(page, admin.user, admin.password)
  await createFolder(page)
  await shoot(page, 'folder-before-upgrade')
})
