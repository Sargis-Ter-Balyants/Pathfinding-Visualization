import { chromium } from 'playwright'

const origin = process.env.PLAYGROUND_URL || 'http://127.0.0.1:4173'
const browser = await chromium.launch()
try {
  const desktop = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  })
  await desktop.goto(origin)
  await desktop.evaluate(() => document.fonts.ready)
  await desktop.getByRole('button', { name: 'Instant', exact: true }).click()
  await desktop.getByRole('status').filter({ hasText: 'Path found' }).waitFor()
  await desktop.mouse.move(750, 95)
  await desktop.screenshot({
    path: 'docs/screenshots/desktop.png',
    fullPage: true,
    animations: 'disabled',
  })

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  await mobile.goto(origin)
  await mobile.evaluate(() => document.fonts.ready)
  await mobile.getByRole('button', { name: 'Instant', exact: true }).click()
  await mobile.getByRole('status').filter({ hasText: 'Path found' }).waitFor()
  await mobile.screenshot({
    path: 'docs/screenshots/mobile.png',
    fullPage: true,
    animations: 'disabled',
  })

  await desktop.getByLabel('Switch to light theme').click()
  await desktop.mouse.move(750, 95)
  await desktop.screenshot({
    path: 'docs/screenshots/light.png',
    fullPage: true,
    animations: 'disabled',
  })

  const share = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await share.goto(origin)
  await share.evaluate(() => document.fonts.ready)
  await share.getByRole('button', { name: 'Instant', exact: true }).click()
  await share.getByRole('status').filter({ hasText: 'Path found' }).waitFor()
  await share.mouse.move(750, 95)
  await share.screenshot({ path: 'public/social-preview.png', animations: 'disabled' })
} finally {
  await browser.close()
}
