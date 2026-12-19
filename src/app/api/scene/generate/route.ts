import { parsePlan, planRequest } from '@/domain/coach/scene-plan'
import { issueScene } from '@/bootstrap/coach-scenes'
import { createCoachClient } from '@/bootstrap/coach'
import { isScenario } from '@/domain/coach/scenarios'
import { NextRequest, NextResponse } from 'next/server'

/* ---- POST ---- */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { prompt, reference, agent } = body

    if (!prompt || typeof prompt !== 'string' || !prompt.trim() || prompt.length > 800 || (reference && !isScenario(reference))) {
      return NextResponse.json({ error: 'Missing prompt' }, { status: 400 })
    }

    const refText = reference
      ? `\n\n## DOMAIN INHERITANCE (strict)
The user wants a NEW scenario that is DIFFERENT in plot but belongs to the SAME domain as their current scenario. Inherit these from the reference scenario below:
- badge / badgeZh — SAME emoji and category (e.g. 🎬 American TV Drama)
- Difficulty — SAME number of goals (3) and similar challenge
- aiRole / setting style — SAME general type of character and environment
- BUT the actual plot, description, conflict, aiFirstLine must be COMPLETELY DIFFERENT — never reuse the reference's story.

Reference scenario:
badge: "${reference.badge}"
title: "${reference.title}"
setting: "${reference.setting}"
aiRole: "${reference.aiRole}"
goals: ${JSON.stringify(reference.goals)}`
      : ''

    const systemPrompt = `You are a scenario generator for an English learning conversation practice app. Generate a complete, immersive English conversation scenario based on the user's request.

Output ONLY valid JSON with these fields:
{
  ${agent === true ? '"userRole":"Human role and stance as a specific noun phrase, never a pronoun","aiRole":"Other party as a distinct role noun and objective","plan":{"mode":"service|negotiation|technical|interview|social|debate","motive":"partner objective","limit":"boundary","criteria":["goal one evidence","goal two evidence","goal three evidence"],"event":{"after":1,"concern":"partner twist"}},' : ''}
  "id": "short-kebab-case-id",
  "badge": "emoji Category Name in English",
  "badgeZh": "emoji 中文分类名",
  "title": "Scenario Title — Subtitle",
  "titleZh": "情景标题 — 副标题",
  "description": "2-3 sentence English description setting up the situation and conflict",
  "descriptionZh": "2-3 sentence Chinese translation of the description",
  "imageSeed": "same-as-id",
  ${agent === true ? '' : '"userRole":"English description of who the user plays","aiRole":"English description of the AI character role",'}
  "setting": "English description of where/when this takes place",
  "aiFirstLine": "The AI character's opening dialogue line in natural English (2-3 sentences)",
  "aiFirstLineZh": "Chinese translation of the opening line",
  "aiFirstLineExpr": [
    { "phrase": "key English phrase from opening line", "explanation": "Chinese explanation why this phrase is useful" },
    { "phrase": "another key English phrase", "explanation": "Chinese explanation" }
  ],
  "goals": [
    { "text": "First progressive goal in English", "textZh": "中文翻译" },
    { "text": "Second progressive goal in English", "textZh": "中文翻译" },
    { "text": "Third progressive goal in English", "textZh": "中文翻译" }
  ]
}

RULES:
- "I" in the request is ALWAYS the human learner (userRole). aiRole is the other side. Check the opening speaker, motive and limit belong exclusively to aiRole. Every goal describes what the LEARNER should do, never the partner. Preserve explicitly assigned roles even if the prompt asks the partner to ask questions.
- Keep each goal under 100 English characters. Keep the setting and role brief.
- ${agent === true ? planRequest : '3 goals must follow trajectory: initiate → negotiate → resolve'}
- Give a natural reason to interact. Avoid forced conflict in casual conversations.
- Setting should be specific and feel real-world
- aiFirstLine must sound like natural spoken English, 2-3 sentences
- badge/badgeZh should match the theme (🚇 Travel, 🍽️ Dining, 💼 Business, 🏥 Medical, 🎓 Academic, 🎬 Entertainment, 🛍️ Shopping, 🏨 Hotel, etc.)
- id and imageSeed use kebab-case, all lowercase
- User's request may be in English or Chinese — generate English scenario content regardless
- aiFirstLineExpr: highlight exactly 2 useful English phrases from the opening line with Chinese explanations of why they're valuable${refText}`

    const msgs = [
      { role: 'system' as const, content: systemPrompt },
      { role: 'user' as const, content: agent === true
        ? JSON.stringify({ humanLearnerRequest: prompt.trim(), exactGoals: prompt.match(/\bGoals:\s*([^.!?]+)/i)?.[1].split(',').map(s => s.trim()).filter((_, i, all) => all.length === 3) }) + '\nAssign roles before planning. First person belongs to userRole, imperatives addressed to the partner describe aiRole. Preserve the requested goals without adding requirements.'
        : prompt.trim() },
    ]

    const result = await createCoachClient().chatStructured({
      messages: msgs, maxTokens: 2048, temperature: 0.9,
    }, { name: 'scenario', validate: isScenario })
    const scene = result.data
    // Leave room for the opening and a learner response, even with multilingual content.
    const goals = scene.goals.map(goal => goal.text)
    if (Buffer.byteLength(JSON.stringify(goals)) > 400 ||
        Buffer.byteLength(JSON.stringify([scene.aiRole, scene.setting, scene.description, scene.aiFirstLine, goals])) > 1550) {
      return NextResponse.json({ error: 'Generated scene too long. Try a narrower topic.' }, { status: 502 })
    }
    const proposedPlan = Reflect.get(scene, 'plan')
    // Criteria describe the same three goals already validated above.
    // Reuse their wording to prevent redundant, incompatible model requirements.
    const plan = agent === true && proposedPlan && typeof proposedPlan === 'object'
      ? parsePlan({ ...proposedPlan, criteria: goals }, [scene.userRole, scene.aiRole])
      : undefined
    Reflect.deleteProperty(scene, 'plan')
    delete scene.mode
    // A long optional event should not disable an otherwise valid role plan.
    if (plan?.event && Buffer.byteLength(JSON.stringify(plan)) > 620) delete plan.event
    if (plan && Buffer.byteLength(JSON.stringify(plan)) <= 620) scene.mode = plan.mode
    delete scene.rubric
    for (const goal of scene.goals) delete goal.evidence
    scene.id = 'generated-' + crypto.randomUUID()
    return NextResponse.json(issueScene(scene, scene.mode ? plan : undefined))
  } catch {
    return NextResponse.json({ error: 'Scenario generation unavailable' }, { status: 502 })
  }
}
