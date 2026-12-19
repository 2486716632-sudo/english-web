import { NextResponse } from 'next/server'

export function POST() {
  return NextResponse.json({ error: "Manual Reading imports use the guarded maintenance script." }, { status: 403 })
}
