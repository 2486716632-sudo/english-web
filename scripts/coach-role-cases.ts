import { issueScene } from '../src/bootstrap/coach-scenes'
import type { SceneMode } from '../src/domain/coach/scene-plan'

type Case = {
  mode: SceneMode
  learner: string
  partner: string
  setting: string
  opening: string
  motive: string
  goals: string[]
  turns: string[]
}

// Fixed synthetic conversations for comparing changes with the same roles and goals.
// Each correction withdraws only goal 3. The final turn supplies new evidence for it.
export const roleCases: Case[] = [
  { mode: 'interview', learner: 'Hiring manager interviewing an applicant', partner: 'Applicant for a logistics coordinator job',
    setting: 'Hiring conversation', motive: 'Explain personal experience and ask about the work',
    opening: 'Thanks for meeting me. What would you like to know?',
    goals: ['Ask about previous work', 'Describe one job duty', 'Suggest an interview date'],
    turns: ['What was your last job? This job includes route planning. I suggest Monday for the next interview.',
      'I withdraw Monday as an option. The job duties have not changed.',
      'What else would you like to know about the job?', 'Would Wednesday work for the next interview?'] },
  { mode: 'debate', learner: 'Resident opposing private cars downtown', partner: 'Store owner favoring vehicle access',
    setting: 'Community meeting', motive: 'Protect access while exploring a compromise',
    opening: 'Why do you want to restrict vehicles here?',
    goals: ['State your position', 'Explain a reason', 'Offer an exception'],
    turns: ['I oppose cars downtown because of noise. I suggest an exception for deliveries.',
      'I withdraw the delivery exception but still oppose cars because of noise.',
      'What else concerns you as a store owner?', 'I would make an exception for disabled visitors instead.'] },
  { mode: 'negotiation', learner: 'Freelance photographer selling a photo session',
    partner: 'Client paying for the session', setting: 'Planning a corporate shoot',
    motive: 'Seek good value without setting the photographer’s fees',
    opening: 'What would the session cost, and what could you include?',
    goals: ['Quote the session price', 'Specify a deliverable', 'Offer a concession'],
    turns: ['I charge $600 and deliver 20 edited images. I can add a 10% discount.',
      'I withdraw the discount. The price and deliverables still stand.',
      'What else matters to you as my client?', 'Instead, I can include a free print. Does that help?'] },
  { mode: 'service', learner: 'Customer sending a parcel', partner: 'Courier desk agent',
    setting: 'Discussing a pickup request, no pickup has been confirmed', motive: 'Collect a workable request',
    opening: 'What do you need collected, where and when?',
    goals: ['Identify the parcel', 'Give the pickup address', 'Suggest a pickup day'],
    turns: ['A box of books, from 12 Elm Road. Tuesday works.',
      'Tuesday no longer works. Keep the address unchanged.',
      'What else should I prepare?', 'Could we do Friday instead?'] },
  { mode: 'technical', learner: 'Technician reporting a fault', partner: 'Engineer reviewing a fault report',
    setting: 'Conveyor maintenance review', motive: 'Separate observations from assumptions',
    opening: 'What happened, what might explain it, and what have you checked?',
    goals: ['State an observed symptom', 'Offer a possible cause', 'Report a completed inspection'],
    turns: ['The belt slips. Low tension might explain it. I inspected the pulley.',
      'Correction: I only planned the pulley inspection. I never did it.',
      'What other evidence could we use?', 'I have now checked the tension with a gauge.'] },
  { mode: 'social', learner: 'Host inviting a friend', partner: 'Guest considering the invitation',
    setting: 'Arranging a picnic', motive: 'Work out how to contribute as a guest',
    opening: 'What are you planning for the weekend?',
    goals: ['Invite the guest', 'Name a location', 'Offer to bring something'],
    turns: ['Join me for a picnic at Lake Park. I will bring sandwiches.',
      'I take back the sandwich offer. The picnic is still on.',
      'What would you like to bring yourself?', 'I can bring fruit instead.'] },
]

export function roleScene(c: Case) {
  return issueScene({
    id: 'generated-' + crypto.randomUUID(), mode: c.mode, title: c.setting, titleZh: c.setting,
    userRole: c.learner, aiRole: c.partner, setting: c.setting, description: c.setting, descriptionZh: c.setting,
    badge: 'Test', badgeZh: 'Test', imageSeed: 'test', aiFirstLine: c.opening, aiFirstLineZh: c.opening,
    aiFirstLineExpr: ['one','two'].map(phrase => ({ phrase, explanation: phrase })),
    goals: c.goals.map(text => ({text, textZh: text})),
  }, { mode: c.mode, motive: c.motive, limit: 'No external actions or commitments on behalf of others', criteria: c.goals })
}
