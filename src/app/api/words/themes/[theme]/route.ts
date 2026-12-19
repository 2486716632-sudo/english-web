import { NextResponse } from 'next/server'

export async function DELETE() {
  // Legacy packs group shared Word rows by theme without recording exclusive ownership.
  return NextResponse.json({
    code: 'LEGACY_PACK_DELETE_BLOCKED',
    error: 'Word pack deletion is paused to protect shared words and review history.',
  }, { status: 409 })
}
