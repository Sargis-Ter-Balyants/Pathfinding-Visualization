import { expect, test, type Page } from '@playwright/test'

const cell = (page: Page, id: number) => page.locator('[data-cell="' + id + '"]')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const status = (page: Page) => page.getByRole('status')
const choose = (page: Page, name: string, value: string) =>
  page.getByRole('combobox', { name, exact: true }).selectOption(value)

async function point(page: Page, id: number) {
  const box = (await cell(page, id).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function drag(page: Page, from: number, to: number) {
  const start = await point(page, from)
  const end = await point(page, to)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y)
  await page.mouse.up()
}

test('runs, pauses, steps, changes speed, stops, replays and clears on a new map', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  await page.goto('/')
  await choose(page, 'Playback speed', '8')
  await button(page, 'Visualize').click()
  await button(page, 'Pause').click()
  await expect(status(page)).toHaveText('Paused')
  await expect(button(page, 'Wall')).toBeDisabled()
  await button(page, 'Step').click()
  await expect(page.locator('[data-trace]').first()).toBeAttached()
  await choose(page, 'Playback speed', '60')
  await button(page, 'Resume').click()
  await button(page, 'Stop').click()
  await expect(status(page)).toHaveText('Stopped')
  await button(page, 'Replay').click()
  await button(page, 'Instant').click()
  await expect(status(page)).toContainText('Path found')
  await expect(page.locator('.route-overlay polyline')).toHaveAttribute('points', /\d.*,/)
  await button(page, 'Generate map').click()
  await expect(status(page)).toHaveText('Ready to visualize')
  await expect(page.locator('[data-trace]')).toHaveCount(0)
  expect(errors).toEqual([])
})

test('edits sparse pointer strokes, erases, paints terrain, and safely moves markers', async ({
  page,
}) => {
  await page.goto('/')
  await drag(page, 0, 8)
  for (let id = 0; id <= 8; id++) await expect(cell(page, id)).toHaveAttribute('data-terrain', '0')
  await button(page, 'Erase').click()
  await drag(page, 0, 8)
  await expect(cell(page, 4)).toHaveAttribute('data-terrain', '1')
  await button(page, 'Terrain').click()
  await choose(page, 'Terrain brush', '8')
  await cell(page, 4).click()
  await expect(cell(page, 4)).toHaveAttribute('data-terrain', '8')
  await drag(page, 213, 236)
  await expect(cell(page, 213)).toHaveAttribute('data-marker', 'start')
  await drag(page, 213, 3)
  await expect(cell(page, 3)).toHaveAttribute('data-marker', 'start')
  const start = await point(page, 3)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(1, 1)
  await page.mouse.up()
  await expect(cell(page, 3)).toHaveAttribute('data-marker', 'start')
  await expect(page.locator('[data-marker="start"]')).toHaveCount(1)
  await button(page, 'Clear walls').click()
  await expect(page.locator('[data-terrain="0"]')).toHaveCount(0)
  await expect(cell(page, 4)).toHaveAttribute('data-terrain', '8')
  await button(page, 'Reset map').click()
  await expect(cell(page, 4)).toHaveAttribute('data-terrain', '1')
})

test('supports keyboard grid editing, shortcuts, no path, and compatibility messages', async ({
  page,
}) => {
  await page.goto('/')
  await page.keyboard.press('n')
  await expect(status(page)).toHaveText('Paused')
  await button(page, 'Clear search').click()
  await choose(page, 'Grid size', '10,5')
  await cell(page, 4).focus()
  await page.keyboard.press('ArrowRight')
  await expect(cell(page, 5)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(cell(page, 5)).toHaveAttribute('data-terrain', '0')
  await drag(page, 15, 45)
  await button(page, 'Instant').click()
  await expect(status(page)).toHaveText('No path found')
  await choose(page, 'Algorithm', 'jps')
  await expect(button(page, 'Visualize')).toBeDisabled()
  await expect(page.getByText('Requires 8 directions · √2 diagonals.')).toBeVisible()
  await choose(page, 'Movement', 'eight')
  await expect(button(page, 'Visualize')).toBeEnabled()
  await choose(page, 'Algorithm', 'floyd')
  await choose(page, 'Grid size', '70,35')
  await expect(page.getByText('Requires a grid of 100 cells or fewer.')).toBeVisible()
  await choose(page, 'Algorithm', 'theta')
  await choose(page, 'Movement', 'any')
  await button(page, 'Instant').click()
  await expect(status(page)).toContainText('Path found')
  await expect(page.locator('.route-overlay polyline')).toHaveAttribute('points', /^\S+ \S+$/)
})

test('uses seed consistently and cancels an active run on a configuration change', async ({
  page,
}) => {
  await page.goto('/')
  await button(page, 'Generate map').click()
  const first = await page
    .locator('[data-terrain="0"]')
    .evaluateAll((cells) => cells.map((node) => node.getAttribute('data-cell')))
  await button(page, 'Generate map').click()
  expect(
    await page
      .locator('[data-terrain="0"]')
      .evaluateAll((cells) => cells.map((node) => node.getAttribute('data-cell'))),
  ).toEqual(first)
  await button(page, 'Visualize').click()
  await choose(page, 'Algorithm', 'dijkstra')
  await expect(status(page)).toHaveText('Ready to visualize')
  await expect(page.locator('[data-trace]')).toHaveCount(0)
  await page.getByLabel('Switch to light theme').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.getByLabel('Keyboard shortcuts and help').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

for (const width of [360, 390, 768, 1024, 1440, 1920]) {
  test(`fits at ${width}px and preserves the map on viewport changes`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    await expect(page.getByRole('grid')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    const first = await page.locator('[data-marker="start"]').getAttribute('data-cell')
    await page.setViewportSize({ width: width < 700 ? 1024 : 390, height: 950 })
    await expect(page.locator('[data-marker="start"]')).toHaveAttribute('data-cell', first!)
    await expect(page.getByRole('grid')).toHaveAttribute('aria-colcount', '30')
    await expect(page.getByRole('grid')).toHaveAttribute('aria-rowcount', '15')
  })
}

test('touch drawing and cancellation release capture', async ({ browserName, browser }) => {
  test.skip(browserName !== 'chromium', 'Touch contact sequences use the Chromium CDP')
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  const page = await context.newPage()
  await page.goto('/')
  await cell(page, 0).scrollIntoViewIfNeeded()
  const start = await point(page, 0)
  const end = await point(page, 8)
  const cdp = await context.newCDPSession(page)
  const scrollBefore = await page.evaluate(() => scrollY)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [end] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] })
  for (let id = 0; id <= 8; id++) await expect(cell(page, id)).toHaveAttribute('data-terrain', '0')
  expect(await page.evaluate(() => scrollY)).toBe(scrollBefore)
  const again = await point(page, 11)
  await page.touchscreen.tap(again.x, again.y)
  await expect(cell(page, 11)).toHaveAttribute('data-terrain', '0')
  await context.close()
})

test('plays advanced searches and shows their algorithm-specific state', async ({ page }) => {
  await page.goto('/')
  await choose(page, 'Grid size', '10,5')
  await choose(page, 'Algorithm', 'jps')
  await choose(page, 'Movement', 'eight')
  await button(page, 'Instant').click()
  await expect(status(page)).toContainText('Path found')
  await expect(page.locator('[data-jump]').first()).toBeAttached()

  await choose(page, 'Algorithm', 'bidirectional')
  await choose(page, 'Movement', 'unit')
  await button(page, 'Instant').click()
  await expect(status(page)).toContainText('Path found')
  await expect(page.locator('[data-side="backward"]').first()).toBeAttached()
  await expect(page.locator('[data-meeting]')).toHaveCount(1)

  await choose(page, 'Preset', 'terrain')
  await button(page, 'Generate map').click()
  await choose(page, 'Algorithm', 'bellman')
  await button(page, 'Instant').click()
  await expect(status(page)).toContainText('Path found')

  await choose(page, 'Algorithm', 'floyd')
  await button(page, 'Instant').click()
  await expect(status(page)).toContainText('Path found')
  await expect(page.getByText('Matrix pivots', { exact: true })).toBeVisible()

  await choose(page, 'Algorithm', 'aco')
  await button(page, 'Instant').click()
  await expect(status(page)).toHaveText(/Path found|Search budget exhausted/)
})

test('supports reduced motion, zoom, and panning on a narrow viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await button(page, 'Zoom in').click()
  const scroll = page.locator('.board-scroll')
  expect(await scroll.evaluate((node) => node.scrollWidth)).toBeGreaterThan(
    await scroll.evaluate((node) => node.clientWidth),
  )
  await button(page, 'Pan grid').click()
  await expect(page.getByRole('grid')).toHaveAttribute('data-pan', 'true')
  await button(page, 'Fit grid').click()
  await expect(page.getByRole('grid')).not.toHaveAttribute('data-pan', 'true')
  await button(page, 'Visualize').click()
  await expect(status(page)).toContainText('Path found', { timeout: 2000 })
})
