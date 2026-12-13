import { expect, type Page, test } from '@playwright/test'
import { action, centre, declare, expectLog, hex, inLog, setUp, startWithElvesKicking, tapPlayer, token, activationControl, blockPlayed } from './helpers'

// A handful of end-to-end flows, deterministic through the fixed seed. The
// rules themselves are tested in the engine; these check the UI drives them.

const BLITZER = 'home-blitzer-1'
const BLACK_ORC = 'home-black-orc-1'
const ELF = 'away-lineman-1'
const ORC_LINEMAN = 'home-lineman-1'

test('start a match and set up both teams', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [
    ['Lineman 1', 12, 5],
    ['Catcher 1', 14, 3],
  ])
  await expect(page.locator('.setup h2')).toHaveText('Orcs set up (receiving)')
  // The engine's reason shows for a hex in the wrong half.
  await page.locator('[data-bench]', { hasText: 'Blitzer 1' }).click()
  // The bench lies over the Elves' half (#128): Peek to tap a hex under it.
  await page.locator('[data-peek]').click()
  await hex(page, 12, 7).click()
  await expect(page.locator('.message')).toHaveText('Set up in your own half')
  await hex(page, 7, 5).click()
  await setUp(page, [['Black Orc 1', 8, 3]])
  await expect(page.locator('[data-when]')).toContainText('Kick-off')
  await expect(token(page, ELF)).toBeVisible()
  await expect(token(page, BLITZER)).toBeVisible()
})

test('setup starts with the first bench player selected, and moves on after each placement (#151)', async ({ page }) => {
  await startWithElvesKicking(page)
  const selected = page.locator('[data-bench].selected')
  const first = await page.locator('[data-bench]').first().getAttribute('data-bench')
  await expect(selected).toHaveAttribute('data-bench', first!)
  // Taps on the pitch alone place the bench in order.
  await hex(page, 12, 5).click()
  await expect(token(page, first!)).toBeVisible()
  const second = await page.locator('[data-bench]').first().getAttribute('data-bench')
  await expect(selected).toHaveAttribute('data-bench', second!)
  await hex(page, 12, 3).click()
  await expect(token(page, second!)).toBeVisible()
  // Picking another by hand still works; then it's back to the first on the bench.
  const last = await page.locator('[data-bench]').last().getAttribute('data-bench')
  await page.locator(`[data-bench="${last}"]`).click()
  await hex(page, 12, 7).click()
  await expect(token(page, last!)).toBeVisible()
  const third = await page.locator('[data-bench]').first().getAttribute('data-bench')
  await expect(selected).toHaveAttribute('data-bench', third!)
})

test('move a player', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  // Touchback, in the centre too (#137): the Orcs give the ball to the Blitzer.
  await expect(page.locator('[data-centre-banner]')).toContainText('TouchbackOrcs give the ball to a player')
  await tapPlayer(page, BLITZER)
  await expect(page.locator('.team-box.on-go .team-name')).toHaveText('Orcs')

  const before = await centre(page, BLITZER)
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 12, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 3 of 6')
  expect(await centre(page, BLITZER)).not.toBe(before)
  // Marked as done once the activation ends, not while it's under way.
  await expect(token(page, BLITZER)).not.toHaveClass(/\bdone\b/)
  await (await activationControl(page, 'End activation')).click()
  await expect(token(page, BLITZER)).toHaveClass(/\bdone\b/)
})

test('a tapped move is walked a hex at a time, and the board waits for it (#112)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()

  // Every place the Blitzer is drawn at, as the board redraws him.
  await page.evaluate((id) => {
    const circle = document.querySelector(`[data-player="${id}"] circle`)!
    const seen: string[] = []
    ;(window as unknown as { seen: string[] }).seen = seen
    new MutationObserver(() => seen.push(`${circle.getAttribute('cx')},${circle.getAttribute('cy')}`)).observe(circle, { attributes: true })
  }, BLITZER)
  await hex(page, 12, 5).click()
  // A tap while he's walking does nothing: he's still going to (12, 5), not (10, 4).
  await expect(page.locator('.board-frame.walking')).toHaveCount(1)
  await hex(page, 10, 4).click()
  await expect(page.locator('.board-frame.walking')).toHaveCount(0)
  await expect(page.locator('.card.active')).toContainText('MA used 3 of 6')
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen)
  expect(new Set(seen).size).toBe(3)
  expect(await centre(page, BLITZER)).toBe(seen.at(-1))
})

test('hovering a reachable hex shows the path; a click walks it (#113)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()

  const path = page.locator('.board .path')
  await hex(page, 12, 5).hover()
  await expect(path).toHaveAttribute('data-path', '9,5 10,5 11,5 12,5')
  await expect(path.locator('.path-step')).toHaveCount(3)
  // Off the pitch, or onto a hex he can't reach, and it's gone.
  await page.mouse.move(0, 0)
  await expect(path).toHaveCount(0)
  await hex(page, 18, 1).hover()
  await expect(path).toHaveCount(0)

  await hex(page, 12, 5).hover()
  await hex(page, 12, 5).click()
  await expect(page.locator('.board-frame.walking')).toHaveCount(0)
  await expect(page.locator('.card.active')).toContainText('MA used 3 of 6')
  await expect(path).toHaveCount(0)
})

test('rules v16: Cancel a Move before doing anything, then Block instead (#121, #103)', async ({ page }) => {
  await startWithElvesKicking(page, 'rules-v16')
  await setUp(page, [['Catcher 1', 10, 5]])
  await setUp(page, [['Black Orc 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLACK_ORC)
  await tapPlayer(page, BLACK_ORC)
  await action(page, 'Move').click()
  // His controls are in his pop-up on the board (#253): tapping him opens it.
  await activationControl(page, 'Cancel')
  const actions = page.locator('[data-player-prompt="activation"]')

  // Nothing done yet: Cancel is offered, and End activation, which he can't use, isn't shown (#298).
  await expect(actions.getByRole('button', { name: 'End activation' })).toHaveCount(0)
  await actions.getByRole('button', { name: 'Cancel' }).click()
  await expectLog(page, "Orcs Black Orc 1's activation is cancelled")

  // He's still the Orcs' to activate, and can Block instead.
  await expect(page.locator('.team-box.on-go .team-name')).toHaveText('Orcs')
  await action(page, 'Block').click()
  await tapPlayer(page, 'away-catcher-1')
  await declare(page, 'Shove')
  await expectLog(page, 'Orcs Black Orc 1 blocks Elves Catcher 1: 4 against 2')
})

test('block', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Black Orc 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLACK_ORC)
  await tapPlayer(page, BLACK_ORC)
  await action(page, 'Block').click()
  // A Block doesn't move him: no path and no reach shading on the board (#113).
  await hex(page, 7, 5).hover()
  await expect(page.locator('.board .path')).toHaveCount(0)
  await expect(page.locator('.board .reach')).toHaveCount(0)
  await tapPlayer(page, ELF)
  const prompt = page.locator('.board-prompt')
  // The odds first, with a way out (#180): nothing is declared yet.
  await expect(prompt).toContainText('Block: ST 4 against 3')
  // Shove or Tackle right there, with Cancel: one prompt, not two (#189).
  await expect(prompt.getByRole('button')).toHaveText(['Shove (100%)', 'Tackle (60%)', 'Cancel'])
  await declare(page, 'Shove')
  // Where the push goes: an arrow each way from him, the hex in the button's name.
  await expect(prompt.getByRole('button')).toHaveText(['Push ➜', 'Push ➜', 'Push ➜'])
  await expect(prompt.getByRole('button', { name: 'Push here (11, 5)' })).toBeVisible()
  // Push straight back, then stay put. Both pop-ups say what the block did (#351).
  await expect(prompt).toContainText('Shove (push)!')
  await hex(page, 11, 5).click()
  await expect(prompt).toContainText('Shove (push)!')
  await expect(prompt.getByRole('button', { name: 'Stay' })).toBeVisible()
  await prompt.getByRole('button', { name: 'Stay' }).click()

  await expectLog(page, 'Orcs Black Orc 1 blocks Elves Lineman 1: 4 against 3')
  await expectLog(page, 'Elves Lineman 1 is pushed to (11, 5)')
  await expect(page.locator('.team-box.on-go .team-name')).toHaveText('Elves')
})

test('see the odds of a block, then cancel it: nothing is declared (#180)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Black Orc 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLACK_ORC)
  await tapPlayer(page, BLACK_ORC)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  const prompt = page.locator('[data-declare="block"]')
  await expect(prompt.locator('.odds')).toHaveText(['Block: ST 4 against 3'])
  await expect(prompt.getByRole('button', { name: /^Tackle \(\d+%\)$/ })).toBeVisible()
  await prompt.getByRole('button', { name: 'Cancel' }).click()
  await expect(prompt).toHaveCount(0)
  await inLog(page, (lines) => expect(lines).not.toContainText('blocks'))
  // His activation goes on: he can still block, and this time does.
  await expect(page.locator('.card.active')).toBeVisible()
  await tapPlayer(page, ELF)
  await declare(page, 'Shove')
  await expectLog(page, 'Orcs Black Orc 1 blocks Elves Lineman 1: 4 against 3')
})

test('see the odds of a foul before kicking: armour and ejection (#180)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Black Orc 1', 9, 5], ['Lineman 1', 8, 4]])
  await hex(page, 1, 1).click()
  // The Black Orc Tackles the Elf down.
  await tapPlayer(page, BLACK_ORC)
  await tapPlayer(page, BLACK_ORC)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  await declare(page, 'Tackle')
  const prompt = page.locator('.board-prompt')
  await expect(prompt).toContainText('Tackle succeeded (defender down)!')
  await hex(page, 11, 5).click()
  await expect(prompt).toContainText('Tackle succeeded (defender down)!')
  await prompt.getByRole('button', { name: 'Stay' }).click()
  await expectLog(page, 'Elves Lineman 1 is knocked down')
  await blockPlayed(page)
  await page.getByRole('button', { name: 'Wait', exact: true }).click()

  // The Orc Lineman walks up and kicks him.
  await tapPlayer(page, ORC_LINEMAN)
  await action(page, 'Foul').click()
  await hex(page, 10, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 2 of 5') // there, his walk done
  await tapPlayer(page, ELF)
  const foul = page.locator('[data-declare="foul"]')
  // No question (#351): the armour broken, then the fouler ejected, in red.
  await expect(foul.locator('.odds')).toHaveCount(0)
  await expect(foul.getByRole('button')).toHaveText(['Foul (40%/20%)', 'Cancel'])
  await expect(foul.locator('.risk')).toHaveText('20%')
  await foul.getByRole('button', { name: 'Cancel' }).click()
  await inLog(page, (lines) => expect(lines).not.toContainText('fouls'))
  await tapPlayer(page, ELF)
  await declare(page, 'Foul')
  await expectLog(page, 'fouls Elves Lineman 1')
})

test('score a touchdown', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)

  // Round 1: the Blitzer runs 8 hexes with the ball (Sprinting), then both sides Wait.
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 17, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 8 of 6')
  await (await activationControl(page, 'End activation')).click()
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await expect(page.locator('[data-when]')).toContainText('Round 2')

  // Round 2: the Elves Wait; the Blitzer steps into the end zone.
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await tapPlayer(page, BLITZER)
  await action(page, 'Move').click()
  await hex(page, 18, 5).click()

  // He's shown in the end zone first, with no banner yet; then the banner, and the pitch is cleared.
  const endZone = await hex(page, 18, 5).boundingBox()
  const scorer = await token(page, BLITZER).boundingBox()
  expect(Math.abs(scorer!.x + scorer!.width / 2 - (endZone!.x + endZone!.width / 2))).toBeLessThan(4)
  await expect(page.locator('[data-centre-banner]')).toHaveCount(0)
  // Nor the ball, which would cover him as he celebrates (#208).
  await expect(page.locator('[data-ball]')).toHaveCount(0)
  await expect(page.locator('[data-centre-banner]')).toContainText('Touchdown!')
  await expect(token(page, BLITZER)).toHaveCount(0)
  await expect(page.locator('[data-score]')).toHaveText('1 – 0')
  await expectLog(page, 'TOUCHDOWN for Orcs! (Orcs Blitzer 1)')
  await expect(page.locator('.setup h2')).toHaveText('Orcs set up (kicking)')
})

test('blitz, then keep moving', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 11, 5]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)

  // Both teams can Blitz. Declaring it greys out the Orcs' Blitz at once, not the Elves' (#172, #253).
  const blitz = (team: string) => page.locator(`.team-box.${team} .round-action[data-action="blitz"]`)
  await expect(blitz('home')).toHaveAttribute('data-free', 'true')
  await expect(blitz('away')).toHaveAttribute('data-free', 'true')
  await tapPlayer(page, BLITZER)
  await action(page, 'Blitz').click()
  await expect(blitz('home')).toHaveAttribute('data-free', 'false')
  await expect(blitz('home')).toHaveClass(/\bused\b/)
  await expect(page.locator('.team-box.home')).toHaveAttribute('title', 'Orcs’ go: 1 player left to activate, Blitz used')
  await expect(blitz('away')).toHaveAttribute('data-free', 'true')
  await hex(page, 10, 5).click()
  await tapPlayer(page, ELF)
  await declare(page, 'Shove')
  const prompt = page.locator('.board-prompt')
  await hex(page, 12, 5).click()
  await prompt.getByRole('button', { name: 'Follow up' }).click()
  await blockPlayed(page)
  await expect(page.locator('.card.active')).toContainText('MA used 2 of 6')

  // Back two hexes, Disengaging from the Elf: 3 more MA.
  await hex(page, 9, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 5 of 6')
  await expectLog(page, 'Elves Lineman 1 is pushed to (12, 5)')
})

test('rules v12: an Elf Lineman Braces against the Blitzer', async ({ page }) => {
  await startWithElvesKicking(page, 'rules-v12')
  await setUp(page, [['Lineman 1', 10, 5]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await tapPlayer(page, BLITZER)
  await action(page, 'Block').click()
  await tapPlayer(page, ELF)
  const prompt = page.locator('.board-prompt')
  // Before declaring, both odds: he may still Brace (#180).
  await expect(prompt.locator('.odds')).toHaveText(['Block: ST 3 against 3', 'With Brace: Shove (N/A), Tackle (50%)'])
  // The Orcs choose Shove; the Elves are asked about the Brace before it's sent (#189).
  await declare(page, 'Shove')
  // Just the buttons (#351): his chance of going down, without the Brace and with it.
  await expect(prompt.getByRole('button')).toHaveText(['Brace (60% → 50% down)', 'Cancel'])
  await prompt.getByRole('button', { name: /^Brace/ }).click()
  // 3 against 4: no Shove, so the Orcs are asked again; the Blitzer's Block cancels the −1, so the Tackle is 50%.
  await expect(page.locator('.message')).toHaveText('He braced: too weak to Shove now')
  await expect(prompt).toContainText('Braced: ST 3 against 4')
  await expect(prompt.getByRole('button')).toHaveText(['Tackle (50%)'])
  await expectLog(page, 'Elves Lineman 1 braces')
})

test.describe('rules v11', () => {
  // The Blitzer starts next to an Elf Lineman, ST 3 each: it may Strength Disengage.
  async function marked(page: Page) {
    await startWithElvesKicking(page, 'rules-v11')
    await setUp(page, [['Lineman 1', 10, 5]])
    await setUp(page, [['Blitzer 1', 9, 5]])
    await hex(page, 1, 1).click()
    await tapPlayer(page, BLITZER)
    await expect(page.locator('[data-when]')).toContainText('Rules v11')
    // The Orcs received, so they have the initiative in round 1.
    await expect(page.locator('.scorebar .round')).toHaveClass(/\bhome\b/)
    await inLog(page, (lines) => expect(lines.locator('li.round-start')).toHaveText('Round 1: Orcs go first'))
    await tapPlayer(page, BLITZER)
    await action(page, 'Move').click()
  }

  test('Strength Disengage one hex, with no roll', async ({ page }) => {
    await marked(page)
    await hex(page, 8, 5).click()
    await expect(page.locator('.board-prompt:not(.player-prompt)')).toHaveCount(0)
    await expectLog(page, 'Orcs Blitzer 1 disengages to (8, 5)')
    await expect(page.locator('.card.active')).toContainText('MA used 1 of 6')
    // A Disengage ends his movement: with nothing else he can do, his activation ends by itself (#294), no pop-up first.
    await expect(page.locator('[data-player-prompt="activation"]')).toHaveCount(0)
    await expect(page.locator('.card.active')).toHaveCount(0, { timeout: 5_000 })
  })

  test('going further means a Dodge: its odds on the route, and the click rolls it with no pop-up (#352)', async ({ page }) => {
    await marked(page)
    // Hovering shows the way, the Dodge's chance on the hex it steps onto.
    await hex(page, 6, 5).hover()
    const path = page.locator('.board .path')
    await expect(path).toHaveAttribute('data-path', /^9,5 .*6,5$/)
    await expect(path.locator('.path-step').first()).toHaveClass(/\bdodge\b/)
    const first = (await path.getAttribute('data-path'))!.split(' ')[1]!
    await expect(page.locator(`[data-dodge-odds="${first}"]`)).toHaveText(/^\d+%$/)
    // One Dodge: no chance of making them all.
    await expect(page.locator('[data-dodge-odds-all]')).toHaveCount(0)
    await hex(page, 6, 5).click()
    await expectLog(page, /Dodge \d+\+: rolled/)
    // No "Dodge?" pop-up came first (a failed Dodge may still offer a re-roll).
    await expect(page.locator('.board-prompt[data-dodge]')).toHaveCount(0)
  })
})

test('the pitch is grass, and can be switched to flat colours, remembered (#163)', async ({ page }) => {
  await startWithElvesKicking(page)
  const fill = () => hex(page, 5, 5).evaluate((el) => (el as SVGElement).style.fill)
  await expect.poll(fill).toMatch(/url\(.*#grass-/)
  // The pitch's own end-zone hexes; the grass filling the rectangle beside them is tinted too (#245).
  await expect(page.locator('svg.board > polygon.tint.endzone')).toHaveCount(9 * 2)
  await page.locator('#menu-button').click()
  await page.locator('#grass').click()
  await expect.poll(fill).toBe('')
  await expect(page.locator('polygon.tint')).toHaveCount(0)
  await page.reload()
  await expect.poll(fill).toBe('')
  await page.locator('#menu-button').click()
  await page.locator('#grass').click()
  await expect.poll(fill).toMatch(/url\(.*#grass-/)
})

test('player sprites can be switched off for initials, and the choice is remembered', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 12, 5]])
  await expect(token(page, ELF).locator('.sprite')).toHaveCount(1)
  // In the header's menu (#128).
  await page.locator('#menu-button').click()
  await page.locator('#icons').click()
  await expect(page.getByRole('menu')).toHaveCount(0)
  await expect(token(page, ELF).locator('.sprite')).toHaveCount(0)
  await expect(token(page, ELF)).toContainText('L1')
  await page.reload()
  await expect(token(page, ELF)).toContainText('L1')
  await page.locator('#menu-button').click()
  await page.locator('#icons').click()
  await expect(token(page, ELF).locator('.sprite')).toHaveCount(1)
})

test('a new round shows its number over the board for a moment, and not again on reload', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  const banner = page.locator('[data-round-banner]')
  await expect(banner).toContainText('Half 1 · Round 1')
  await expect(banner).toContainText('Orcs go first')
  await expect(banner).toHaveClass(/\bhome\b/)
  // It fades by itself, and the board stays usable meanwhile.
  await expect(banner).toHaveCount(0, { timeout: 4000 })

  // Both sides Wait: round 2, with the Elves going first.
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await page.getByRole('button', { name: 'Wait', exact: true }).click()
  await expect(banner).toContainText('Round 2')
  await expect(banner).toHaveClass(/\baway\b/)

  // The saved match comes back on reload without the banner.
  await page.reload()
  await expect(page.locator('[data-when]')).toContainText('Round 2')
  await expect(banner).toHaveCount(0)
})

test('the match log opens over the board and closes again (#127)', async ({ page }) => {
  await startWithElvesKicking(page, 'rules-v16')
  // Hidden by default: only the log bar, with the newest two lines on one (#253).
  await expect(page.locator('.log-lines')).toHaveCount(0)
  await expect(page.locator('[data-log-ticker]')).toHaveText('Elves won the toss and chose to kick off')
  await setUp(page, [['Lineman 1', 12, 5]])
  await expect(page.locator('[data-log-ticker]')).toHaveText('Elves won the toss and chose to kick off · Elves have set up')
  // No Log button in the bar: the log bar opens the log.
  await expect(page.locator('#log-button')).toHaveCount(0)

  // The log bar, then the close button.
  await page.locator('[data-log-ticker]').click()
  await expect(page.getByRole('dialog', { name: 'Match log' })).toBeVisible()
  await expect(page.locator('.log-lines li')).toHaveText(['Elves won the toss and chose to kick off', 'Elves have set up'])
  await page.locator('#log-close').click()
  await expect(page.locator('.log-lines')).toHaveCount(0)

  // The ticker, then Escape.
  await page.locator('[data-log-ticker]').click()
  await expect(page.getByRole('dialog', { name: 'Match log' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  // A tap outside the panel.
  await page.locator('[data-log-ticker]').click()
  await page.locator('[data-log-overlay]').click({ position: { x: 5, y: 5 } })
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('layout: a bigger board, each team’s round in the score bar, three columns under the board (#128, #253)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await startWithElvesKicking(page, 'rules-v16')
  await setUp(page, [['Lineman 1', 13, 5]])
  await setUp(page, [['Blitzer 1', 9, 5], ['Black Orc 1', 9, 3]])
  await hex(page, 1, 1).click()
  await tapPlayer(page, BLITZER)
  await expect(page.locator('.team-box.on-go .team-name')).toHaveText('Orcs')

  // The board fills the window: wider than the 912px beside the old side panel, and nothing scrolls.
  const board = (await page.locator('svg.board').boundingBox())!
  expect(board.width).toBeGreaterThan(1050)
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true)

  // Under the board: Undo first in the commands, the player, the log. New match, Export, Import, icons and grass in the menu.
  await expect(page.locator('.board-foot .commands #undo')).toBeVisible()
  await expect(page.locator('.board-foot .player-box')).toBeVisible()
  await expect(page.locator('.board-foot [data-log-ticker]')).toBeVisible()
  await page.locator('#menu-button').click()
  await expect(page.getByRole('menuitem')).toHaveText(['New match', 'Match log', 'Export match', 'Import match', 'Show initials', 'Hide dice', 'Flat pitch'])
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toHaveCount(0)

  // Each team's block in the score bar (#253): Momentum, the activations left as text, and its once-a-round
  // actions, greyed out once used (the Blitz no longer a bolt, #172); the Orcs' block in full colour, the Elves' faded.
  await expect(page.locator('.team-box.home .momentum')).toHaveAttribute('data-momentum', '2')
  await expect(page.locator('.scorebar .team-box.home .left-count')).toHaveText('2 activations')
  await expect(page.locator('.team-box.home .round-action')).toHaveText(['Blitz', 'Pass', 'Hand-off', 'Foul'])
  await expect(page.locator('.team-box .bolt')).toHaveCount(0)
  await expect(page.locator('.team-box.away .left-count')).toHaveText('1 activation')
  await expect(page.locator('.team-box.home')).toHaveCSS('opacity', '1')
  await expect(page.locator('.team-box.away')).not.toHaveCSS('opacity', '1')
  await expect(page.locator('.blitz-badge')).toHaveCount(0)

  await page.getByRole('button', { name: 'Momentum', exact: true }).click()
  await expect(page.locator('.team-box.home .double')).toHaveText('double')
  await expect(page.locator('.team-box.home .momentum')).toHaveAttribute('data-momentum', '1')
  await expect(page.locator('.team-box.away .momentum')).toHaveAttribute('data-momentum', '2')

  // The row under the board is one size whatever is in it, so the board doesn't change size: a player selected, then a Blitz.
  const size = async () => JSON.stringify(await page.locator('svg.board').boundingBox())
  const start = await size()
  await tapPlayer(page, BLITZER)
  await expect(page.locator('.player-box .player-name')).toHaveText('Orcs Blitzer 1')
  expect(await size()).toBe(start)
  await action(page, 'Blitz').click()
  await expect(page.locator('.card.active')).toBeVisible()
  await expect(page.locator('.team-box.home .left-count')).toHaveText('2 activations') // still counted during the activation
  await expect(page.locator('.team-box.home .round-action[data-action="blitz"]')).toHaveAttribute('data-free', 'false')
  expect(await size()).toBe(start)
  await hex(page, 11, 5).click()
  await hex(page, 11, 5).click()
  await expect(page.locator('.card.active')).toContainText('MA used 2 of 6')
  expect(await size()).toBe(start)

  // The pop-up lists every action, the ones not allowed greyed out with the reason as a tooltip.
  await (await activationControl(page, 'End activation')).click()
  await tapPlayer(page, BLACK_ORC) // the Orcs' second go of their double activation
  const blitz = action(page, 'Blitz')
  await expect(blitz).toHaveAttribute('aria-disabled', 'true')
  await expect(blitz).toHaveAttribute('title', 'Your team has already used its Blitz this round')
  await expect(action(page, 'Move')).not.toHaveAttribute('aria-disabled')
})

test('setup on a wide screen: the bench over the other half of the board, and Peek (#128)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await startWithElvesKicking(page)
  // The Elves set up on the right, so their bench lies over the left half, see-through.
  const overlay = page.locator('[data-setup-overlay]')
  await expect(overlay).toHaveClass(/over-left/)
  const board = (await page.locator('svg.board').boundingBox())!
  const box = (await overlay.boundingBox())!
  expect(box.x + box.width).toBeLessThan(board.x + board.width / 2)
  await expect(page.locator('.panel .setup')).toHaveCount(0)
  // Peek hides it for a moment.
  await page.locator('[data-peek]').click()
  await expect(overlay).toHaveClass(/peeking/)
  await expect(overlay).not.toHaveClass(/peeking/, { timeout: 4000 })
  // The Orcs' bench lies over the right half.
  await setUp(page, [['Lineman 1', 13, 5]])
  await expect(overlay).toHaveClass(/over-right/)
})

test('a kick-off flies straight to where it comes down, then hops on its bounce (#161, #171)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Blitzer 1', 9, 5]])
  // Record every hex the ball heads for, with how it moves there and the time.
  await page.evaluate(() => {
    const seen: [string, string, number][] = []
    ;(window as unknown as { ballSeen: typeof seen }).ballSeen = seen
    new MutationObserver(() => {
      const ball = document.querySelector('[data-ball]')
      const at = ball?.getAttribute('data-ball')
      const phase = ball?.closest('[data-ball-phase]')?.getAttribute('data-ball-phase') ?? 'rest'
      if (at && (seen.at(-1)?.[0] !== at || seen.at(-1)?.[1] !== phase)) seen.push([at, phase, performance.now()])
    }).observe(document.querySelector('svg.board')!, { subtree: true, attributes: true, childList: true })
  })
  // Seed 1: the kick at (4,5) drifts 3 hexes to (1,5) and bounces back to (2,5).
  await hex(page, 4, 5).click()
  const seen = () => page.evaluate(() => (window as unknown as { ballSeen: [string, string, number][] }).ballSeen.map(([at, phase]) => `${at} ${phase}`))
  // The drift is where it comes down: one flight to (1,5), then the bounce.
  await expect.poll(seen).toEqual(['1,5 flight', '2,5 hop', '2,5 rest'])
  // The flight takes most of a second, the hop a moment.
  const times = await page.evaluate(() => (window as unknown as { ballSeen: [string, string, number][] }).ballSeen.map(([, , t]) => t))
  expect(times[1]! - times[0]!).toBeGreaterThan(500)
  expect(times[2]! - times[1]!).toBeGreaterThan(100)
  await page.locator('[data-log-ticker]').click()
  await expect(page.locator('.log-dialog')).toContainText('The ball drifts to (1, 5)')
  await expect(page.locator('.log-dialog')).toContainText('The ball bounces to (2, 5)')
})

test('a match of one run of rounds names no half (v20, #135)', async ({ page }) => {
  await startWithElvesKicking(page, 'rules-v20')
  await expect(page.locator('[data-when]')).toContainText('Rules v20')
  await expect(page.locator('[data-when]')).not.toContainText('Half')
})
