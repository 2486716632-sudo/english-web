import { expect, test } from '@playwright/test'
import { wordtyperCatalog } from '../../src/bootstrap/wordtyper-catalog'
import { samples } from '../book-samples'
import { books } from '../../src/bootstrap/word-books'

const baseURL = 'http://127.0.0.1:39174'
test.use({ baseURL, channel: 'msedge' })
test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    return url.origin === baseURL && !url.pathname.startsWith('/api/') ? route.continue() : route.abort()
  })
})

test('reading preserves annotations, history flags and favorite without importing', async ({ page }) => {
  const paths: string[] = []
  await page.route(baseURL + '/api/reading/**', route => {
    paths.push(new URL(route.request().url()).pathname)
    return route.fulfill({ json: { article: {
      id: 12, title: 'A test trip', tags: '[]', content: 'Check the date.', createdAt: '2026-12-18',
      vocabItems: ['check', 'date'].map((word, i) => ({ id: i, word, type: 'word',
        definition: i ? '日期' : '核对', contextSentence: 'Check the date.',
        phonetic: i ? 'deɪt' : 'tʃek', addedToReview: !!i })),
    } } })
  })
  await page.goto('/reading/12')
  for (const text of ['核对', '/tʃek/', '✓ Added', '日期']) await expect(page.getByText(text, { exact: true })).toBeVisible()
  await expect(page.getByText('+ Review')).toHaveCount(0)
  await page.getByRole('button', { name: 'Favorite' }).click()
  await expect.poll(() => paths).toContain('/api/reading/12/favorite')
  expect(paths).toContain('/api/reading/12/read')
  expect(paths.some(p => p.endsWith('/vocab'))).toBe(false)
})

test('exam catalog separates planned titles from topic packs and test data', async ({ page }, info) => {
  await page.route(baseURL + '/api/words/books', route => route.fulfill({ json: { queues: books('test', undefined, info.outputPath('catalog.sqlite'), wordtyperCatalog()) } }))
  await page.goto('/words/books')
  for (const name of ['大学英语四级', '大学英语六级', '雅思', '托福', '考研英语']) await expect(page.getByRole('button', { name })).toBeVisible()
  await expect(page.getByText(/日常出行|实验室英语|查看释义/)).toHaveCount(0)
  await page.getByRole('button', { name: '大学英语四级' }).click()
  await expect(page.getByRole('heading', { name: 'abandon' })).toBeVisible()
})

test('books survive lost acknowledgment, retry, switching and reload', async ({ page }, info) => {
  const db = info.outputPath('test.sqlite')
  let lost = true
  await page.route(baseURL + '/api/words/books', route => {
    const req = route.request()
    const grade = req.method() === 'POST' ? req.postDataJSON() : undefined
    const queues = books('test', grade, db, samples)
    if (grade && lost) {
      lost = false
      return route.abort()
    }
    return route.fulfill({ json: { queues } })
  })
  await page.goto('/words')
  const click = (name: string) => page.getByRole('button', { name }).click()
  await click('Word Books')
  await click('日常出行')
  await click('查看释义')
  await click('忘了')
  await expect(page.getByRole('status')).toContainText('保存未确认')
  await click('重试保存')
  await expect(page.getByRole('status')).toContainText('已保存')
  await expect(page.getByRole('heading', { name: 'record' })).toBeVisible()
  await click('实验室英语')
  await expect(page.getByRole('heading', { name: 'check' })).toBeVisible()
  await click('日常出行')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'check' })).toBeVisible()
  await click('查看释义')
  await click('记得')
  await expect(page.getByText('当前没有到期的词')).toBeVisible()
  expect(books('test', undefined, db, samples)[1].fresh).toHaveLength(2)
})
