import { expect, type Locator, type Page } from '@playwright/test'

// Helpers for driving a match through the UI. Seed 1 is fixed throughout:
// the Elves, away, kick off (no coin toss, #194), and a kick at the Orcs'
// corner (1,1) goes out for a touchback.

export const SEED = 1

export const hex = (page: Page, col: number, row: number) => page.locator(`[data-hex="${col},${row}"]`)
export const token = (page: Page, playerId: string) => page.locator(`[data-player="${playerId}"]`)

/** Start a match, Orcs at home against the Elves: the Elves, away, kick off and set up first. */
export async function startWithElvesKicking(page: Page, rules = 'rules-v31'): Promise<void> {
  await page.goto('/')
  await page.selectOption('#config', rules)
  await page.fill('#seed', String(SEED))
  await page.getByRole('button', { name: 'Start match' }).click()
  await expect(page.locator('.setup h2')).toHaveText('Elves set up (kicking)')
}

/** Where the rest of a bench goes: rows 3 and 7 at the back of the team's half, clear of the wide zones and the play in the middle. */
const SPARE: Record<'home' | 'away', [number, number][]> = {
  home: [[1, 3], [2, 3], [3, 3], [1, 7], [2, 7], [3, 7], [4, 3]],
  away: [[18, 3], [17, 3], [16, 3], [18, 7], [17, 7], [16, 7], [15, 3]],
}

/**
 * Place players by bench name (e.g. "Lineman 1") on hexes, then the rest of
 * the bench out of the way (every player must be set up, #200), then end setup.
 */
export async function setUp(page: Page, placements: [string, number, number][]): Promise<void> {
  const team = (await page.locator('[data-bench]').first().getAttribute('data-bench'))!.startsWith('away-') ? 'away' : 'home'
  for (const [name, col, row] of placements) {
    await page.locator('[data-bench]', { hasText: name }).click()
    await hex(page, col, row).click()
  }
  const taken = new Set(placements.map(([, col, row]) => `${col},${row}`))
  const spare = SPARE[team].filter(([col, row]) => !taken.has(`${col},${row}`))
  for (let i = 0; (await page.locator('[data-bench]').count()) > 0; i++) {
    await page.locator('[data-bench]').first().click()
    await hex(page, ...spare[i]!).click()
  }
  await page.getByRole('button', { name: 'End setup' }).click()
}

/** Tap a player's token (the token sits over its hex). */
/** An action in the selected player's pop-up (the bar no longer lists them, #128). */
export function action(page: Page, name: string) {
  return page.locator('[data-player-prompt="actions"]').getByRole('button', { name, exact: true })
}

export async function tapPlayer(page: Page, playerId: string): Promise<void> {
  await ballLanded(page)
  await blockPlayed(page)
  await token(page, playerId).click()
}

/** Wait for a block to have played out (#336): the board waits for it, so a test must too. */
export async function blockPlayed(page: Page): Promise<void> {
  await expect(page.locator('[data-staging]')).toHaveCount(0, { timeout: 10_000 })
}

/** Wait for the ball to come to rest (#171): taps on the board wait while it's in the air, so a test must too. */
export async function ballLanded(page: Page): Promise<void> {
  await expect(page.locator('.ball-flight')).toHaveCount(0, { timeout: 10_000 })
}

/** Send the foul whose odds are shown (#180), or the block with its Shove or Tackle (#189). */
export async function declare(page: Page, name: 'Foul' | 'Shove' | 'Tackle'): Promise<void> {
  await page.locator('[data-declare]').getByRole('button', { name: new RegExp(`^${name}`) }).click()
}

export async function centre(page: Page, playerId: string): Promise<string> {
  const circle = token(page, playerId).locator('circle')
  return `${await circle.getAttribute('cx')},${await circle.getAttribute('cy')}`
}

/**
 * A control of the active player's activation (End activation, Cancel, Aim pass, Leap), in
 * his pop-up on the board (#253): tapping him opens it if it isn't open already.
 */
export async function activationControl(page: Page, name: string): Promise<Locator> {
  const prompt = page.locator('[data-player-prompt="activation"]')
  if (!(await prompt.isVisible())) {
    await ballLanded(page)
    await page.locator('.token.selected').first().click()
  }
  return prompt.getByRole('button', { name, exact: true })
}

/** Open the match log (#127) from the log bar under the board (#253), run the checks on its lines, and close it again. */
export async function inLog(page: Page, check: (lines: Locator) => Promise<void>): Promise<void> {
  await page.locator('[data-log-ticker]').click()
  try {
    await check(page.locator('.log-lines'))
  } finally {
    await page.locator('#log-close').click()
  }
}

/** The match log contains this text. */
export async function expectLog(page: Page, text: string | RegExp): Promise<void> {
  await inLog(page, (lines) => expect(lines).toContainText(text))
}
