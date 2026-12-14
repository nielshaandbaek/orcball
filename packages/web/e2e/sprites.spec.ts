import { expect, type Page, test } from '@playwright/test'
import { fileURLToPath } from 'node:url'
import { action, declare, expectLog, hex, setUp, startWithElvesKicking, tapPlayer, token, activationControl, blockPlayed } from './helpers'

// Animated sprites (#208). Each player's sprite says which animation it's
// showing in data-anim. The one-off animations last well under a second, so
// rather than catch them in the act, every animation each player shows is
// recorded as it happens and checked afterwards.

const BLITZER = 'home-blitzer-1'
const BRUTE = 'home-brute-1'
const ELF = 'away-thrower-1'

/** Start recording the animations these players show, in order, without repeats. */
async function watch(page: Page, ids: string[]): Promise<void> {
  await page.evaluate((ids) => {
    const seen: Record<string, string[]> = {}
    ;(window as unknown as { anims: Record<string, string[]> }).anims = seen
    for (const id of ids) {
      const token = document.querySelector(`[data-player="${id}"]`)!
      const list: string[] = (seen[id] = [])
      const note = () => {
        const anim = token.querySelector('[data-anim]')?.getAttribute('data-anim')
        if (anim && list.at(-1) !== anim) list.push(anim)
      }
      note()
      new MutationObserver(note).observe(token, { attributes: true, subtree: true, attributeFilter: ['data-anim'] })
    }
  }, ids)
}

const seen = (page: Page, id: string) => page.evaluate((id) => (window as unknown as { anims: Record<string, string[]> }).anims[id] ?? [], id)

test('players stand idle, run while they move, and are idle again after (#208)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await expect(token(page, BLITZER).locator('[data-anim]')).toHaveAttribute('data-anim', 'idle')
  // The Orcs at home in red, the Elves away in blue.
  await expect(token(page, BLITZER).locator('.sprite')).toHaveAttribute('data-sheet', /sprites\/orcs\/red\/blitzer\.png/)
  await expect(token(page, 'away-thrower-1').locator('.sprite')).toHaveAttribute('data-sheet', /sprites\/elves\/blue\/thrower\.png/)
  // Pixel art, drawn crisp (Safari's crisp-edges, the others' pixelated).
  expect(await page.locator('pattern.sprite-frame image').first().evaluate((el) => getComputedStyle(el).imageRendering)).toMatch(/pixelated|crisp-edges/)

  await watch(page, [BLITZER])
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 12, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 3 of 5')
  await expect(token(page, BLITZER).locator('[data-anim]')).toHaveAttribute('data-anim', 'idle')
  expect(await seen(page, BLITZER)).toEqual(['idle', 'running', 'idle'])

  // He runs facing the way he goes: back to the left, then he faces his attacking end again.
  const sprite = token(page, BLITZER).locator('[data-anim]')
  await expect(sprite).toHaveAttribute('data-facing', 'right')
  await hex(page, 10, 5).click()
  await expect(sprite).toHaveAttribute('data-facing', 'left')
  await expect(sprite).toHaveAttribute('data-anim', 'running')
  await expect(page.locator('.card.active')).toContainText('MA used 5 of 5')
  await expect(sprite).toHaveAttribute('data-facing', 'right')
})

test('a Tackle: the attacker blocks, the player knocked down falls and lies there (#208)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 10, 5]])
  await setUp(page, [['Brute 1', 9, 5]])
  // A kick at (2,1) goes out too; with the dice that follow, the Brute's Tackle lands.
  await hex(page, 2, 1).click()
  await tapPlayer(page, BRUTE)
  await watch(page, [BRUTE, ELF])

  // The Brute Tackles the Elf, pushing him back first, and stays put.
  await tapPlayer(page, BRUTE)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  await declare(page, 'Tackle')
  await hex(page, 11, 5).click()
  await page.locator('.board-prompt').getByRole('button', { name: 'Stay' }).click()
  await expectLog(page, 'Elves Thrower 1 is knocked down')
  // He lies there: the fall's last frame, for as long as he's down.
  await expect(token(page, ELF)).toHaveClass(/\bprone\b/)
  await expect(token(page, ELF).locator('[data-anim]')).toHaveAttribute('data-anim', 'falling')

  await expect(token(page, BRUTE).locator('[data-anim]')).toHaveAttribute('data-anim', 'idle')
  expect(await seen(page, BRUTE)).toEqual(['idle', 'blocking', 'idle'])
  // Once the block is decided (#336), pushed back, he stumbles and falls.
  expect(await seen(page, ELF)).toEqual(['idle', 'stumbling', 'falling'])
})

test('a block plays once it is decided: nothing moves while the push and follow-up are chosen, then the swing, the stumble and fall (#336)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 10, 5]])
  await setUp(page, [['Brute 1', 9, 5]])
  // A kick at (2,1) goes out too; with the dice that follow, the Brute's Tackle lands.
  await hex(page, 2, 1).click()
  await tapPlayer(page, BRUTE)
  await tapPlayer(page, BRUTE)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  // Every animation either player shows, in order, with the time it started.
  await page.evaluate((ids) => {
    const log: string[] = []
    ;(window as unknown as { order: string[] }).order = log
    for (const id of ids) {
      const token = document.querySelector(`[data-player="${id}"]`)!
      let last = ''
      new MutationObserver(() => {
        const anim = token.querySelector('[data-anim]')?.getAttribute('data-anim') ?? ''
        if (anim !== last) log.push(`${id}:${anim}`)
        last = anim
      }).observe(token, { attributes: true, subtree: true, attributeFilter: ['data-anim'] })
    }
  }, [BRUTE, ELF])
  const centreOf = () => token(page, ELF).locator('circle').evaluate((c) => `${c.getAttribute('cx')},${c.getAttribute('cy')}`)
  const before = await centreOf()
  await declare(page, 'Tackle')
  await hex(page, 11, 5).click()
  // The follow-up is being asked: the Elf is pushed in the game, but still drawn standing where he was, and nobody has moved.
  await expect(page.locator('.board-prompt').getByRole('button', { name: 'Stay' })).toBeVisible()
  expect(await centreOf()).toBe(before)
  await expect(token(page, ELF)).not.toHaveClass(/\bprone\b/)
  expect(await page.evaluate(() => (window as unknown as { order: string[] }).order)).toEqual([])
  await page.locator('.board-prompt').getByRole('button', { name: 'Stay' }).click()
  // Now it plays: the swing, then the stumble back and the fall; the armour die (his) once he has fallen.
  const playing = await page.evaluate((elf) => ({
    staging: document.querySelectorAll('[data-staging]').length,
    armour: document.querySelectorAll(`[data-die][data-for="${elf}"]`).length,
  }), ELF)
  expect(playing).toEqual({ staging: 1, armour: 0 })
  const armour = page.locator(`[data-die][data-for="${ELF}"]`).first()
  await expect(armour).toBeVisible({ timeout: 5_000 })
  await expect(page.locator('[data-staging]')).toHaveCount(0)
  await blockPlayed(page)
  const order = await page.evaluate(() => (window as unknown as { order: string[] }).order)
  expect(order.indexOf(`${BRUTE}:blocking`)).toBe(0)
  expect(order.indexOf(`${ELF}:stumbling`)).toBeGreaterThan(0)
  expect(order.indexOf(`${ELF}:falling`)).toBeGreaterThan(order.indexOf(`${ELF}:stumbling`))
  expect(await centreOf()).not.toBe(before)
  await expect(token(page, ELF)).toHaveClass(/\bprone\b/)
})

test('the scorer celebrates his touchdown before the pitch is cleared (#208)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)

  // Round 1: the Blitzer runs 6 hexes with the ball, Sprinting, and is winded.
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 15, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 6 of 5')
  await (await activationControl(page, 'End activation')).click()
  await expect(token(page, BLITZER).locator('[data-anim]')).toHaveAttribute('data-anim', 'winded')
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await expect(page.locator('[data-when]')).toContainText('Round 2')

  // Round 2: the Elves Wait; the Blitzer steps into the end zone.
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await watch(page, [BLITZER])
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 18, 5).click()
  await expect(page.locator('[data-centre-banner]')).toContainText('Touchdown!')
  expect(await seen(page, BLITZER)).toEqual(expect.arrayContaining(['victory']))
})

test('a Shove: the attacker blocks, the player shoved stumbles and stands again (#208)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 10, 5]])
  await setUp(page, [['Brute 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BRUTE)
  await watch(page, [BRUTE, ELF])

  await tapPlayer(page, BRUTE)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  await declare(page, 'Shove')
  await hex(page, 11, 5).click()
  await page.locator('.board-prompt').getByRole('button', { name: 'Stay' }).click()
  await expectLog(page, 'Elves Thrower 1 is pushed to (11, 5)')
  await blockPlayed(page)
  await expect(token(page, ELF).locator('[data-anim]')).toHaveAttribute('data-anim', 'idle')
  await expect(token(page, BRUTE).locator('[data-anim]')).toHaveAttribute('data-anim', 'idle')
  expect(await seen(page, BRUTE)).toEqual(['idle', 'blocking', 'idle'])
  expect(await seen(page, ELF)).toEqual(['idle', 'stumbling', 'idle'])
})

test('a failed Dodge: he trips forward and lies face down (#315)', async ({ page }) => {
  // Seed 1: the Orc Blitzer's Dodge 6+ rolls a 4; his coach turns down the re-roll.
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await expect(page.locator('[data-round-banner], [data-centre-banner]')).toHaveCount(0, { timeout: 5_000 })
  await watch(page, [BLITZER])
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  // Two steps, so the first is a Dodge rather than a Strength Disengage.
  await hex(page, 7, 5).click()
  // The Dodge goes with no pop-up (#352).
  await page.locator('[data-reroll]').getByRole('button', { name: 'Cancel' }).click()
  await expectLog(page, 'Orcs Blitzer 1 is knocked down')
  const sprite = token(page, BLITZER).locator('[data-anim]')
  // Face down for as long as he's down, facing the way he ran.
  await expect(sprite).toHaveAttribute('data-anim', 'tripping')
  await expect(sprite).toHaveAttribute('data-facing', 'left')
  await page.waitForTimeout(1_500)
  await expect(sprite).toHaveAttribute('data-anim', 'tripping')
  expect(await seen(page, BLITZER)).not.toContain('falling')
  await page.screenshot({ path: test.info().outputPath('face-down.png') })
})

test('at full time the winners celebrate where they stood and the losers slump', async ({ page }) => {
  // A v40 match between two Novice computers, seed 4: the Elves beat the Orcs 2–0 after command 335.
  await page.goto('/')
  await page.getByRole('button', { name: 'Start match' }).click()
  await page.locator('#import').setInputFiles(fileURLToPath(new URL('./fixtures/rules-v40-orcs-elves-seed-4.json', import.meta.url)))
  const at = page.locator('[data-replay-at]')
  await expect(at).toHaveText('Command 0 of 335')
  // Round by round to the last, then a command at a time to the one before the end.
  while (!(await page.locator('#replay-next-round').isDisabled())) await page.locator('#replay-next-round').click()
  while ((await at.textContent()) !== 'Command 334 of 335') await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-when]')).toContainText('Full time')
  // The players are still on the pitch, the Elves celebrating, the Orcs slumped.
  const elves = page.locator('.token.away [data-anim]')
  const orcs = page.locator('.token.home [data-anim]')
  expect(await elves.count()).toBeGreaterThan(0)
  expect(await orcs.count()).toBeGreaterThan(0)
  for (const anim of await elves.evaluateAll((els) => els.map((e) => e.getAttribute('data-anim')))) expect(anim).toBe('victory')
  for (const anim of await orcs.evaluateAll((els) => els.map((e) => e.getAttribute('data-anim')))) expect(anim).toBe('disappointment')
  // Three celebrations later the winners are idle again; the losers stay slumped.
  await expect(elves.first()).toHaveAttribute('data-anim', 'idle', { timeout: 5_000 })
  await expect(orcs.first()).toHaveAttribute('data-anim', 'disappointment')
})
