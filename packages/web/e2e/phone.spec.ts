import { expect, type Page, test } from '@playwright/test'
import { centre, hex, setUp, startWithElvesKicking, tapPlayer, token } from './helpers'

// On a phone the panel sits below the board, out of sight (#91). A whole
// activation plays from prompts next to the player, with no scrolling.

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const BLITZER = 'home-blitzer-1'
const scrolled = (page: Page) => page.evaluate(() => window.scrollY)

test('select a player, Move and end the activation without scrolling', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER) // the touchback gives him the ball
  await page.evaluate(() => window.scrollTo(0, 0))

  // Tapping him opens his actions beside him.
  await tapPlayer(page, BLITZER)
  const actions = page.locator('[data-player-prompt="actions"]')
  await expect(actions).toContainText('Blitzer 1')
  // As icons in a ring around him (#342), clockwise from the top, named for their actions.
  expect(await actions.getByRole('button').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('aria-label')))).toEqual(['Move', 'Block', 'Blitz', 'Pass', 'Hand-off', 'Foul'])
  await actions.getByRole('button', { name: 'Move' }).click()
  await expect(actions).toHaveCount(0)
  await expect(page.locator('.message')).toHaveText('Tap the player again for End activation and his other options')

  // Move: the first tap on a hex only shows the way there (#113), the second goes.
  const before = await centre(page, BLITZER)
  await hex(page, 12, 5).tap()
  await expect(page.locator('.board .path')).toHaveAttribute('data-path', '9,5 10,5 11,5 12,5')
  await expect(page.locator('.message')).toHaveText('Tap the hex again to move there')
  expect(await centre(page, BLITZER)).toBe(before)
  // Then tap him for his controls; tapping a hex closes them again.
  await hex(page, 12, 5).tap()
  await expect(page.locator('[data-player-prompt="activation"]')).toHaveCount(0)
  // He walks there a step at a time; the board takes taps again once he's arrived.
  await expect(page.locator('.board-frame.walking')).toHaveCount(0)
  await tapPlayer(page, BLITZER)
  const controls = page.locator('[data-player-prompt="activation"]')
  await expect(controls.getByRole('button', { name: 'End activation' })).toBeVisible()
  await tapPlayer(page, BLITZER)
  await expect(controls).toHaveCount(0)
  await tapPlayer(page, BLITZER)
  await controls.getByRole('button', { name: 'End activation' }).click()
  await expect(token(page, BLITZER)).toHaveClass(/\bdone\b/)

  expect(await scrolled(page)).toBe(0)
})

test('tapping elsewhere closes the actions, and another player moves them', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 16, 9]])
  await setUp(page, [
    ['Blitzer 1', 9, 5],
    ['Lineman 1', 9, 9],
  ])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await page.evaluate(() => window.scrollTo(0, 0))

  await tapPlayer(page, BLITZER)
  const actions = page.locator('[data-player-prompt="actions"]')
  await expect(actions).toContainText('Blitzer 1')
  await tapPlayer(page, 'home-lineman-1')
  await expect(actions).toContainText('Lineman 1')
  // A hex well clear of his ring of actions (#342), which on a phone reaches a few hexes out.
  await hex(page, 3, 2).click()
  await expect(actions).toHaveCount(0)
  expect(await scrolled(page)).toBe(0)
})

test('a second tap on the selected player closes his actions, and sends nothing (#347)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [
    ['Blitzer 1', 9, 5],
    ['Lineman 1', 9, 9],
  ])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await page.evaluate(() => window.scrollTo(0, 0))

  await tapPlayer(page, BLITZER)
  const actions = page.locator('[data-player-prompt="actions"]')
  await expect(actions).toContainText('Blitzer 1')
  await tapPlayer(page, BLITZER)
  await expect(actions).toHaveCount(0)
  // Nobody was activated: all 7 of his players are still to go.
  await expect(page.locator('.team-box.on-go')).toContainText('7 activations')
})

test('a touchback asks for a tap on a player, in a small prompt that covers none of them', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Thrower 1', 16, 9]])
  const orcs: [string, number, number][] = [
    ['Blitzer 1', 2, 1], // at the top: a tall prompt beside him went off the screen
    ['Lineman 1', 5, 3],
    ['Lineman 2', 9, 5],
    ['Runner 1', 7, 7],
    ['Blitzer 2', 3, 9],
  ]
  await setUp(page, orcs)
  await hex(page, 1, 1).click() // out: a touchback
  await page.evaluate(() => window.scrollTo(0, 0))

  const prompt = page.locator('.board-prompt')
  await expect(prompt).toContainText('Tap one of the marked players.')
  await expect(prompt.getByRole('button')).toHaveCount(0)
  const box = (await prompt.boundingBox())!
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)

  // Every Orc can still be tapped: nothing lies over his token.
  for (const id of ['home-blitzer-1', 'home-lineman-1', 'home-lineman-2', 'home-thrower-1', 'home-blitzer-2']) {
    const c = (await token(page, id).boundingBox())!
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x!, y!)?.closest('[data-player]')?.getAttribute('data-player'), [c.x + c.width / 2, c.y + c.height / 2])
    expect(hit, id).toBe(id)
  }
  await tapPlayer(page, 'home-thrower-1')
  await expect(page.locator('.team-box.on-go .team-name')).toHaveText('Orcs')
})

test('the ring of actions: icons big enough to tap, all on the screen, for a player on the edge of the pitch (#342)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [
    ['Blitzer 1', 9, 5],
    ['Lineman 1', 9, 9],
  ])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await page.evaluate(() => window.scrollTo(0, 0))

  // The icons pop out from his centre: measured without the animation, they're at their full size at once.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // The Lineman stands on the bottom row.
  await tapPlayer(page, 'home-lineman-1')
  const ring = page.locator('[data-player-prompt="actions"]')
  await expect(ring).toContainText('Lineman 1')
  const icons = ring.getByRole('button')
  await expect(icons).toHaveCount(6)
  const { width, height } = page.viewportSize()!
  for (const icon of await icons.all()) {
    const box = (await icon.boundingBox())!
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(height)
  }
  // His Move is in the slot at the top, above his token.
  const move = (await ring.getByRole('button', { name: 'Move', exact: true }).boundingBox())!
  const him = (await token(page, 'home-lineman-1').boundingBox())!
  expect(move.y + move.height).toBeLessThanOrEqual(him.y + him.height / 2)
})
