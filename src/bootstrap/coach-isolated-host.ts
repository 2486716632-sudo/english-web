import { createHash } from 'node:crypto'

// Pin the verified scratch host without publishing its address.
export function isIsolatedHost(hostname: string) {
  return createHash('sha256').update(hostname).digest('hex') === '470b2dbcd24fd9526ecb8a419e42a269e4b60bfe900033b7433765958a5c5a4d'
}
