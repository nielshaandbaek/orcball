import { expect, type Page, test } from '@playwright/test'
import { centre, SEED } from './helpers'

// Setup formations (#360): use one, save the setup by name, use it again; kept in this browser.

/** A v40 match, Orcs against Elves: the Elves set up first, to kick. */
async function start(page: Page): Promise<void> {
  await page.goto('/')
  await page.selectOption('#config', 'rules-v40')
  await page.selectOption('#home-team', 'orcs')
  await page.selectOption('#away-team', 'elves')
  await page.fill('#seed', String(SEED))
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.locator('.setup h2')).toHaveText('Elves set up (kicking)')
}

/** Where each Elf on the pitch stands, by the centre of his token. */
async function elves(page: Page): Promise<Record<string, string>> {
  const ids = await page.locator('[data-player^="away-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-player')!))
  const where: Record<string, string> = {}
  for (const id of ids) where[id] = await centre(page, id)
  return where
}

test('use a preset, save the setup, and use it again (#360)', async ({ page }) => {
  await start(page)
  const formations = page.locator('[data-formations]')
  const select = formations.getByRole('combobox', { name: 'Formation' })
  // The computer's formations for the Elves, kicking, as presets.
  const presets = await select.locator('option').evaluateAll((os) => os.map((o) => o.textContent!).filter((t) => t.endsWith('(preset)')))
  expect(presets.length).toBeGreaterThan(1)
  await select.selectOption({ label: presets[0]! })
  await formations.getByRole('button', { name: 'Use' }).click()
  await expect(page.locator('.setup .hint').first()).toContainText('7 of 7 on the pitch')
  const first = await elves(page)

  // Saved by name, it's listed first, and can be deleted (a preset can't).
  await formations.getByRole('button', { name: 'Save formation' }).click()
  await page.getByRole('textbox', { name: 'Formation name' }).fill('My wall')
  await page.locator('[data-formation-save]').getByRole('button', { name: 'Save' }).click()
  await expect(select.locator('option').nth(1)).toHaveText('My wall')

  // Another preset moves them; the saved one puts them back where they stood.
  await select.selectOption({ label: presets[1]! })
  await formations.getByRole('button', { name: 'Use' }).click()
  await expect.poll(() => elves(page)).not.toEqual(first)
  await select.selectOption({ label: 'My wall' })
  await formations.getByRole('button', { name: 'Use' }).click()
  await expect.poll(() => elves(page)).toEqual(first)

  // Kept in this browser: still there after a reload.
  await page.reload()
  await expect(page.locator('[data-formations]').getByRole('combobox', { name: 'Formation' }).locator('option').nth(1)).toHaveText('My wall')
  await page.locator('[data-formations]').getByRole('combobox', { name: 'Formation' }).selectOption({ label: 'My wall' })
  await page.locator('[data-formations]').getByRole('button', { name: 'Delete' }).click()
  await expect(page.locator('[data-formations] option', { hasText: 'My wall' })).toHaveCount(0)
})
