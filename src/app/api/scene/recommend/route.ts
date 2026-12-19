import { createCoachClient } from '@/bootstrap/coach'
import { NextRequest, NextResponse } from 'next/server'

interface RecommendRequest {
  practicedTags?: string[]
  count?: number
  excludeTitles?: string[]
}

export async function POST(request: NextRequest) {
  try {
    const body: RecommendRequest = await request.json()
    const practicedTags = body.practicedTags ?? []
    const count = body.count ?? 4
    const excludeTitles = body.excludeTitles ?? []

    const validList = (items: unknown) => Array.isArray(items) && items.length <= 20 &&
      items.every(item => typeof item === 'string' && item.length <= 160)
    if (!validList(practicedTags) || !validList(excludeTitles) || !Number.isInteger(count) || count < 1 || count > 8) {
      return NextResponse.json({ error: 'Invalid recommendation request' }, { status: 400 })
    }

    const systemPrompt = `You are a smart scenario recommendation engine for an English learning app.

Output ONLY valid JSON with this structure:
{
  "recommendations": [
    {
      "badge": "emoji English category",
      "badgeZh": "emoji 中文分类",
      "title": "Short scenario title in English",
      "prompt": "A 1-2 sentence detailed prompt describing the scenario for generating later. Include setting, conflict, and roles."
    }
  ]
}

RULES — strict:
1. HIGH-FREQUENCY TRAINING: Survival basics (ordering food, asking directions, shopping, hotel check-in) MUST reappear in varied forms (steak → coffee order, street → subway directions) if the user hasn't practiced them recently. These are core seeds.
2. ANTI-BUBBLE DIVERSITY: If the user has practiced a tag recently, DEMOTE it. Prioritize untouched dimensions: housing rental, medical, complaint/refund, job interview, small talk, academic discussion, tech support.
3. WEAKNESS TARGETING: Each recommendation should cover a different life dimension — no two same-category scenarios in one response.
4. Generate exactly ${count} recommendations.
5. Titles should be short and catchy (under 50 chars).
6. Prompts should be specific enough for a scenario generator to produce a full scene.

User's practiced tags so far: ${practicedTags.length > 0 ? practicedTags.join(', ') : 'none — first visit'}
${practicedTags.length === 0 ? 'Start with 4 essential survival scenarios from different categories (e.g. dining, transportation, shopping).' : 'Ensure none of the recommended categories overlap with recently practiced tags. Prioritize uncovered areas.'}
${excludeTitles.length > 0 ? `DO NOT recommend these specific scenarios (already shown): ${excludeTitles.join('; ')}` : ''}`

    const result = await createCoachClient().chatStructured({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: 'Recommend scenarios for my next practice.' },
      ],
      maxTokens: 1024, temperature: 0.85,
    }, {
      name: 'recommendations',
      validate(value): value is { recommendations: Record<string, string>[] } {
        if (!value || typeof value !== 'object' || !('recommendations' in value)) return false
        const items = value.recommendations
        return Array.isArray(items) && items.length === count && items.every(item =>
          item && ['badge', 'badgeZh', 'title', 'prompt'].every(key =>
            typeof item[key] === 'string' && item[key].trim() && item[key].length <= 800))
      },
    })
    return NextResponse.json(result.data)
  } catch {
    return NextResponse.json({ error: 'Recommendations unavailable' }, { status: 502 })
  }
}
