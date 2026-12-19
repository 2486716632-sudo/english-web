const allowedParameters = new Set([
  'sslmode', 'channel_binding', 'connect_timeout', 'schema', 'pgbouncer',
])

/** @param {string} value */
function parseDatabaseUrl(value) {
  const unquoted = value.trim().replace(/^(['"])(.*)\1$/, '$2')
  if (/[\s\\#]/.test(unquoted)) return null

  let url
  try {
    url = new URL(unquoted)
  } catch {
    return null
  }

  const host = url.hostname.toLowerCase()
  const port = url.port || '5432'
  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) || !url.username ||
    !/^(?:[a-z0-9-]+(?:\.[a-z0-9-]+)*|\[[a-f0-9:]+\])$/.test(host) ||
    port === '0' || !/^\/[A-Za-z0-9_-]+$/.test(url.pathname)
  ) return null

  return { url, host, port, target: `${host}:${port}${url.pathname}` }
}

/** @param {URLSearchParams} parameters */
function isSupportedQuery(parameters) {
  const seen = new Set()
  for (const [name, value] of parameters) {
    if (!allowedParameters.has(name) || seen.has(name) || !/^[A-Za-z0-9_-]+$/.test(value)) {
      return false
    }
    seen.add(name)
  }
  return true
}

/** @param {NonNullable<ReturnType<typeof parseDatabaseUrl>>} database */
function databaseIdentity({ host, port, url }) {
  // Neon exposes both pooled and direct hostnames for the same endpoint.
  let endpoint = host.endsWith('.neon.tech') ? host.replace(/-pooler(?=\.)/, '') : host
  if (['localhost', '127.0.0.1', '[::1]'].includes(host)) endpoint = 'localhost'
  return `${endpoint}:${port}${url.pathname}`
}

/** @param {Record<string, string | undefined>} [env] */
function requireMaintenanceDatabaseUrl(env = process.env) {
  const candidateUrl = env.MAINTENANCE_DATABASE_URL
  const approvedTarget = env.MAINTENANCE_DATABASE_TARGET
  if (!candidateUrl?.trim() || !approvedTarget?.trim()) {
    throw new Error('Database maintenance blocked: set MAINTENANCE_DATABASE_URL and MAINTENANCE_DATABASE_TARGET for an approved isolated database.')
  }

  const candidate = parseDatabaseUrl(candidateUrl)
  if (!candidate || !isSupportedQuery(candidate.url.searchParams)) {
    throw new Error('Database maintenance blocked: MAINTENANCE_DATABASE_URL is invalid or uses unsupported connection options.')
  }
  if (candidate.target !== approvedTarget.trim()) {
    throw new Error('Database maintenance blocked: MAINTENANCE_DATABASE_URL does not match MAINTENANCE_DATABASE_TARGET (host:port/database).')
  }

  if (env.DATABASE_URL?.trim()) {
    const learning = parseDatabaseUrl(env.DATABASE_URL)
    // An unknown option on the learning URL could override how a driver resolves its target.
    if (!learning || !isSupportedQuery(learning.url.searchParams)) {
      throw new Error('Database maintenance blocked: cannot identify the DATABASE_URL target for comparison.')
    }
    if (databaseIdentity(learning) === databaseIdentity(candidate)) {
      throw new Error('Database maintenance blocked: the maintenance target matches the DATABASE_URL target.')
    }
  }

  return candidate.url.href
}

module.exports = { requireMaintenanceDatabaseUrl }
