import { expect, test } from '@playwright/test'
import { action, ballLanded, expectLog, hex, setUp, startWithElvesKicking, tapPlayer, activationControl } from './helpers'

// The ball in the air (#171): a pass flies from the thrower to the target,
// with its shadow on the pitch, once it has left his hands.

const THROWER = 'home-thrower-1'

test('a pass flies once it leaves his hands, its shadow on the pitch; a failed one straight to where its scatters end (#171)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [
    ['Thrower 1', 5, 5],
    ['Lineman 1', 8, 5],
  ])
  await hex(page, 1, 1).click()
  // Touchback: the Thrower gets the ball.
  await tapPlayer(page, THROWER)
  await page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { phases: string[] }).phases = seen
    new MutationObserver(() => {
      const flight = document.querySelector('[data-ball-phase]')
      const note = flight ? `${flight.getAttribute('data-ball-phase')}${flight.querySelector('.ball-shadow') ? '+shadow' : ''}` : 'rest'
      if (seen.at(-1) !== note) seen.push(note)
    }).observe(document.querySelector('svg.board')!, { subtree: true, attributes: true, childList: true })
  })

  await tapPlayer(page, THROWER)
  await action(page, 'Pass').click()
  await (await activationControl(page, 'Aim pass')).click()
  // While aiming, only Cancel: no End activation to tap by mistake (#299).
  const activation = page.locator('[data-player-prompt="activation"]')
  await expect(activation.getByRole('button')).toHaveText(['Cancel'])
  // Aimed at the Lineman: a tap on him. No question, just the buttons, the odds on the first (#299, #351).
  await tapPlayer(page, 'home-lineman-1')
  await expect(page.locator('.board-prompt').getByRole('button')).toHaveText([/^Pass \(\d+%\)$/, 'Cancel'])
  // With the player and his action on top, as in his other pop-ups (#351).
  await expect(page.locator('.board-prompt .player-line')).toHaveText('Thrower 1: Pass')
  await page.locator('.board-prompt').getByRole('button', { name: /^Pass \(/ }).click()
  // Seed 1: the pass fails and a Momentum re-roll is offered, saying what failed, not the dice (#351). The ball stays in his hands meanwhile.
  await expect(page.locator('.board-prompt')).toContainText('Pass failed!')
  await expect(page.locator('.board-prompt').getByRole('button')).toHaveText(['Re-roll (1 Momentum)', 'Cancel'])
  expect(await page.evaluate(() => (window as unknown as { phases: string[] }).phases)).toEqual(['rest'])
  // Taking the failure: the inaccurate pass scatters in the air, so it flies straight to where the scatters end.
  await page.locator('.board-prompt').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.locator('[data-ball-phase="flight"]')).toHaveCount(1)
  await ballLanded(page)
  await expectLog(page, 'The ball scatters')
  const phases = await page.evaluate(() => (window as unknown as { phases: string[] }).phases)
  // In the air it has a shadow on the pitch. (The observer may catch the flight a moment before its
  // shadow is drawn, so the shadow is looked for among the flight's phases, not only the first.)
  expect(phases[1]!.startsWith('flight')).toBe(true)
  expect(phases).toContain('flight+shadow')
  // One flight, not a flight and then hops along the scatters. (Its shadow fades as it comes down, so
  // the phases are compared without it.)
  const runs = phases.map((p) => p.split('+')[0]).filter((p, i, all) => i === 0 || p !== all[i - 1])
  expect(runs.filter((p) => p === 'flight')).toHaveLength(1)
  expect(phases.at(-1)).toBe('rest')
})

test('with players as initials the ball is a plain circle, with sprites the ball sprite (#337)', async ({ page }) => {
  await startWithElvesKicking(page)
  await setUp(page, [['Lineman 1', 16, 9]])
  await setUp(page, [['Thrower 1', 5, 5]])
  await hex(page, 1, 1).click()
  // Touchback: the Thrower gets the ball.
  await tapPlayer(page, THROWER)
  await expect(page.locator('image.ball[data-ball]')).toHaveCount(1)
  await expect(page.locator('circle.ball')).toHaveCount(0)
  await page.locator('#menu-button').click()
  await page.locator('#icons').click()
  await expect(page.locator('circle.ball[data-ball]')).toHaveCount(1)
  await expect(page.locator('image.ball')).toHaveCount(0)
})
