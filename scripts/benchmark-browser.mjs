import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { dirname, extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const repository = dirname(dirname(fileURLToPath(import.meta.url)))
const previous = process.argv[2]
if (!previous) throw new Error('Pass the path to the baseline CRA production build.')
const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
}

async function serve(directory) {
  const root = resolve(directory)
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    const path = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname))
    if (!path.startsWith(root + sep)) {
      response.writeHead(404).end()
      return
    }
    try {
      const data = await readFile(path)
      response
        .writeHead(200, { 'content-type': mime[extname(path)] ?? 'application/octet-stream' })
        .end(data)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { server, url: 'http://127.0.0.1:' + server.address().port }
}

const before = await serve(previous)
const after = await serve(join(repository, 'dist'))
const browser = await chromium.launch()
const runs = 16
const stat = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b)
  return [sorted[Math.floor(sorted.length / 2)], sorted[Math.ceil(sorted.length * 0.95) - 1]]
    .map((ms) => ms.toFixed(2))
    .join(' / ')
}

async function instantAction(page, legacy) {
  return page.evaluate((legacyMode) => {
    const root = document.querySelector(legacyMode ? '.grid' : '.visualizer')
    const action = [...document.querySelectorAll('button')].find(
      (element) => element.textContent.trim() === (legacyMode ? 'Visualize' : 'Instant'),
    )
    return new Promise((resolve, reject) => {
      const watch = new MutationObserver(() => {
        const done = legacyMode
          ? root.querySelector('.gridItem[style*="wheat"]')
          : root.querySelector('.workspace-status[data-phase="completed"]')
        if (!done) return
        const time = performance.now() - began
        watch.disconnect()
        clearTimeout(timeout)
        resolve(time)
      })
      const timeout = setTimeout(() => {
        watch.disconnect()
        reject(new Error('The grid did not finish'))
      }, 5000)
      watch.observe(root, { subtree: true, attributes: true, childList: true })
      const began = performance.now()
      action.click()
    })
  }, legacy)
}

async function center(locator) {
  const box = await locator.boundingBox()
  return [box.x + box.width / 2, box.y + box.height / 2]
}

async function measure(page, legacy, url) {
  if (legacy)
    await page.addInitScript(() => {
      Math.random = () => 0.9
    })
  await page.goto(url)
  const tiles = page.locator(legacy ? '.gridItem' : '[data-cell]')
  if (legacy) {
    await page.locator('[name=Size]').selectOption('2450')
    await page.locator('[name=Speed]').selectOption('true')
  } else {
    await page.getByRole('combobox', { name: 'Grid size', exact: true }).selectOption('70,35')
    await page.getByRole('combobox', { name: 'Algorithm', exact: true }).selectOption('dijkstra')
  }
  await page.waitForFunction(
    (target) => document.querySelectorAll(target).length === 2450,
    legacy ? '.gridItem' : '[data-cell]',
  )
  if (!legacy) {
    // Match the original 70×35 midpoint and endpoints with its obstacles cleared.
    for (const [from, to] of [
      [1204, 1207],
      [1246, 1242],
    ]) {
      await page.mouse.move(...(await center(tiles.nth(from))))
      await page.mouse.down()
      await page.mouse.move(...(await center(tiles.nth(to))))
      await page.mouse.up()
    }
  }
  const clear = page.getByRole('button', { name: legacy ? 'Clear' : 'Clear search', exact: true })
  const cards = page.locator(legacy ? '.gridItem[style*="wheat"]' : '[data-trace]')
  const timings = []
  for (let i = 0; i < runs + 3; i++) {
    if (legacy || i) await clear.click()
    if (legacy)
      await page.waitForFunction(
        () => !document.querySelector('.gridItem[style*="black"], .gridItem[style*="wheat"]'),
      )
    else await page.waitForFunction(() => !document.querySelector('[data-trace]'))
    const duration = await instantAction(page, legacy)
    if (i >= 3) timings.push(duration)
  }
  const explored = await cards.count()
  if (!legacy) await clear.click()

  // One real mouse move crosses 12 cells. Measure event-to-DOM-update time,
  // and count how many cells actually changed across the jump.
  const startIndex = 72
  const endIndex = 84
  const first = await center(tiles.nth(startIndex))
  const last = await center(tiles.nth(endIndex))
  const editTimes = []
  let drawn = 0
  for (let i = 0; i < runs + 3; i++) {
    await page.getByRole('button', { name: legacy ? 'Clear' : 'Clear walls', exact: true }).click()
    await page.mouse.move(...first)
    await page.mouse.down()
    const firstCell = tiles.nth(startIndex)
    const endCell = tiles.nth(endIndex)
    await firstCell.evaluate(
      (cell, mode) =>
        new Promise((resolve) => {
          const check = () =>
            mode ? cell.style.backgroundColor === 'black' : cell.dataset.terrain === '0'
          if (check()) return resolve()
          const watch = new MutationObserver(() => {
            if (check()) {
              watch.disconnect()
              resolve()
            }
          })
          watch.observe(cell, { attributes: true })
        }),
      legacy,
    )
    await endCell.evaluate((cell, mode) => {
      let began
      const read = (event) => {
        if (event.clientX >= cell.getBoundingClientRect().left) {
          began = performance.now()
          window.removeEventListener('pointermove', read, true)
        }
      }
      window.addEventListener('pointermove', read, true)
      window.strokeMeasurement = new Promise((resolve) => {
        const watch = new MutationObserver(() => {
          const wall = mode ? cell.style.backgroundColor === 'black' : cell.dataset.terrain === '0'
          if (wall && began !== undefined) {
            watch.disconnect()
            resolve(performance.now() - began)
          }
        })
        watch.observe(cell, { attributes: true })
      })
    }, legacy)
    await page.mouse.move(...last)
    const duration = await page.evaluate(() =>
      Promise.race([
        window.strokeMeasurement,
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error('Stroke did not reach the end')), 3000),
        ),
      ]),
    )
    await page.mouse.up()
    if (i >= 3) editTimes.push(duration)
    drawn = await page.locator(legacy ? '.gridItem[style*="black"]' : '[data-terrain="0"]').count()
  }
  return { instant: stat(timings), edit: stat(editTimes), explored, drawn }
}

try {
  const viewport = { width: 1440, height: 1000 }
  const pageBefore = await browser.newPage({ viewport })
  const pageAfter = await browser.newPage({ viewport })
  const baseline = await measure(pageBefore, true, before.url)
  const modern = await measure(pageAfter, false, after.url)
  console.log(
    `Chromium ${browser.version()}. ${runs} samples after three warmups per action. Median / p95 milliseconds.`,
  )
  console.table({ baseline, modern })
} finally {
  await browser.close()
  before.server.close()
  after.server.close()
}
