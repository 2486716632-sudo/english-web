import { NextRequest, NextResponse } from 'next/server'

const localHost = /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/i

export function proxy(request: NextRequest) {
  const host = request.headers.get('host') ?? ''
  const origin = request.headers.get('origin')
  if (!localHost.test(host) ||
      request.headers.get('sec-fetch-site') === 'cross-site' ||
      (origin !== null && origin !== `http://${host}`)) {
    return NextResponse.json({ error: 'API access is limited to the local application origin.' }, { status: 403 })
  }

  return NextResponse.next()
}

export const config = { matcher: '/api/:path*' }
