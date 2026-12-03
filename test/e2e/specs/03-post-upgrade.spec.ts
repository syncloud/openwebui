import { test, expect } from '../fixtures'
import { adminUser, signIn, expandFolders, folder, openAdminPanel } from '../helpers/openwebui'
import { shoot } from '../helpers/screenshot'

test('folder survives the upgrade', async ({ page }) => {
  const admin = adminUser()
  await signIn(page, admin.user, admin.password)
  await expandFolders(page)
  await expect(folder(page)).toBeVisible()
  await shoot(page, 'folder-after-upgrade')
  await openAdminPanel(page)
  await shoot(page, 'admin-panel-after-upgrade')
})
