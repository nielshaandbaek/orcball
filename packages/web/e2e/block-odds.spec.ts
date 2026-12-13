import { expect, type Page, test } from '@playwright/test'
import { action, ballLanded, expectLog, hex, SEED, tapPlayer } from './helpers'

// From rules v37 (#348): no block pop-up. During a Block or Blitz, each
// opponent next to him that he could block shows his odds under his feet;
// a tap on him blocks.

const BLITZER = 'home-blitzer-1'
const ELF = 'away-lineman-1' // Brace

/** Place the named player first, then whoever is first on the bench, on these hexes in turn; then end setup. */
async function fill(page: Page, first: string, hexes: [number, number][]): Promise<void> {
  for (const [i, [col, row]] of hexes.entries()) {
    const bench = i === 0 ? page.locator('[data-bench]', { hasText: first }) : page.locator('[data-bench]').first()
    await bench.click()
    await hex(page, col, row).click()
  }
  await page.getByRole('button', { name: 'End setup' }).click()
}

/** A v40 match, Orcs to go after a touchback: the Elf Lineman on `elf`, the Orc Blitzer on (9,5), the rest at the back. */
async function start(page: Page, elf: [number, number]): Promise<void> {
  // No coin toss since v23: the away team (the Elves) kicks.
  await page.goto('/')
  await page.selectOption('#config', 'rules-v40')
  await page.selectOption('#home-team', 'orcs')
  await page.selectOption('#away-team', 'elves')
  await page.fill('#seed', String(SEED))
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.locator('.setup h2')).toHaveText('Elves set up (kicking)')
  await fill(page, 'Lineman 1', [elf, [14, 2], [14, 3], [14, 4], [14, 6], [14, 7], [14, 8]])
  await fill(page, 'Blitzer 1', [[9, 5], [5, 2], [5, 3], [5, 4], [5, 6], [5, 7], [5, 8]])
  await hex(page, 1, 1).click()
  await ballLanded(page)
  await tapPlayer(page, 'home-lineman-1')
}

/** The defender's coach is asked about his Brace (hot-seat): he doesn't. */
async function noBrace(page: Page): Promise<void> {
  await page.locator('[data-kind="blocking.brace"]').getByRole('button', { name: "Don't brace" }).click()
}

test('a Block: the odds by the opponent, and a tap blocks with no pop-up (#348)', async ({ page }) => {
  await start(page, [10, 5])
  await tapPlayer(page, BLITZER)
  await action(page, 'Block').click()
  const odds = page.locator(`[data-block-odds="${ELF}"]`)
  // He has Brace: the odds if he Braces, marked B. The defender down, then the attacker down (red).
  await expect(odds.locator('text')).toHaveText(/^B \d+%\/\d+%$/)
  await expect(odds.locator('.attacker')).toHaveText(/^\d+%$/)

  await tapPlayer(page, ELF)
  await expect(page.locator('[data-declare]')).toHaveCount(0)
  await noBrace(page)
  await expectLog(page, /Orcs Blitzer 1 blocks Elves Lineman 1/)
})

test('a Blitz: no odds by an opponent he must walk up to first (#348)', async ({ page }) => {
  await start(page, [12, 5])
  await tapPlayer(page, BLITZER)
  await action(page, 'Blitz').click()
  await expect(page.locator('.block-odds')).toBeAttached()
  await expect(page.locator(`[data-block-odds="${ELF}"]`)).toHaveCount(0)
})
