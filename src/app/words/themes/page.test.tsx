// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import ThemesPage from './page'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('tab=custom'),
}))

it('keeps legacy packs visible and explains that deletion is paused', async () => {
  const originalMeta = JSON.stringify({ 'travel-pack': { label: 'Travel Pack', emoji: '✈️' } })
  const metaKey = 'english-assistant-custom-theme-meta'
  localStorage.setItem(metaKey, originalMeta)
  const request = vi.fn().mockResolvedValue({
    json: async () => ({ themes: [{ theme: 'travel-pack', count: 4 }] }),
  })
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    await act(async () => { root.render(<ThemesPage />) })
    expect(container.textContent).toContain('Travel Pack')
    expect(container.textContent).toContain('Word pack deletion is paused to protect shared words and review history.')
    expect([...container.querySelectorAll('button')].some(button => /delete/i.test(button.title || button.textContent || ''))).toBe(false)
    expect(request.mock.calls).toEqual([['/api/words/themes']])
    expect(localStorage.getItem(metaKey)).toBe(originalMeta)
  } finally {
    await act(async () => { root.unmount() })
    container.remove()
    localStorage.removeItem(metaKey)
    vi.unstubAllGlobals()
  }
})
