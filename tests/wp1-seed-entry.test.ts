import { afterEach, expect, it, vi } from 'vitest'

const originalArgs = process.argv
const mocks = vi.hoisted(() => ({
  initialize: vi.fn(),
  disconnect: vi.fn(),
  adapter: vi.fn(),
}))

vi.mock('dotenv/config', () => ({}))
vi.mock('../prisma/initialize-vocabulary', () => ({ initializeVocabulary: mocks.initialize }))
vi.mock('@prisma/adapter-neon', () => ({
  PrismaNeon: class { constructor(options: unknown) { mocks.adapter(options) } },
}))
vi.mock('../src/generated/prisma/client', () => ({
  PrismaClient: class { $disconnect = mocks.disconnect },
}))

afterEach(() => {
  process.argv = originalArgs
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.resetModules()
  vi.clearAllMocks()
})

it('routes ordinary Seed through the initializer using the checked URL and the current baked artifact', async () => {
  const url = 'postgresql://runner@sandbox.example.invalid/wp1'
  vi.stubEnv('DATABASE_URL', 'postgresql://learner@learning.example.invalid/english')
  vi.stubEnv('MAINTENANCE_DATABASE_URL', url)
  vi.stubEnv('MAINTENANCE_DATABASE_TARGET', 'sandbox.example.invalid:5432/wp1')
  process.argv = ['node', 'prisma/seed.ts']
  vi.spyOn(console, 'log').mockImplementation(() => {})
  mocks.initialize.mockResolvedValueOnce(0)

  await import('../prisma/seed')

  await vi.waitFor(() => expect(mocks.disconnect).toHaveBeenCalledOnce())
  expect(mocks.adapter).toHaveBeenCalledWith({ connectionString: url })
  const [, words] = mocks.initialize.mock.calls[0]
  expect(words).toHaveLength(2849)
  expect(words).toContainEqual(expect.objectContaining({ partOfSpeech: '', source: 'ielts' }))
  expect(words).toContainEqual(expect.objectContaining({ source: 'theme', theme: expect.any(String) }))
})

it.each(['--supplement', '--reset'])('refuses %s before creating a database adapter', async (flag) => {
  process.argv = ['node', 'prisma/seed.ts', flag]
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never)

  await import('../prisma/seed')

  await vi.waitFor(() => expect(exit).toHaveBeenCalledWith(1))
  expect(log).toHaveBeenCalledWith('Seed failed:', expect.objectContaining({ message: expect.stringContaining('disabled') }))
  expect(mocks.adapter).not.toHaveBeenCalled()
  expect(mocks.initialize).not.toHaveBeenCalled()
})
