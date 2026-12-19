import { NextResponse } from 'next/server'

export function POST() {
  return NextResponse.json({ error: "Automatic history cleanup is disabled to preserve learning records." }, { status: 403 })
}
