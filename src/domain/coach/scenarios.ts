interface ScenarioGoal {
  text: string
  textZh: string
  evidence?: string
}

export interface ScenarioSeed {
  mode?: import('./scene-plan').SceneMode
  rubric?: {
    version: string
    difficulty: 'intermediate'
    factors: string[]
  }
  id: string
  badge: string
  badgeZh: string
  title: string
  titleZh: string
  description: string
  descriptionZh: string
  imageSeed: string
  userRole: string
  aiRole: string
  setting: string
  aiFirstLine: string
  aiFirstLineZh: string
  aiFirstLineExpr: { phrase: string; explanation: string }[]
  goals: ScenarioGoal[]
}

/* ================================================================
   Seed Scenarios — identity + goals only, no scripts
   ================================================================ */
export const SEED_SCENARIOS: ScenarioSeed[] = [
  {
    id: 'racecar-engine',
    rubric: { version: 'v1', difficulty: 'intermediate', factors: ["measurement terminology","deadline pressure"] },
    badge: '🔧 Mechanical Engineering',
    badgeZh: '🔧 机械工程',
    title: 'Racing Engine — Tolerance Showdown',
    titleZh: '赛车发动机 — 公差对攻',
    description: 'You are a fellow Formula Student team member working late on the racecar engine. Your teammate has been analyzing the spindle speed calculations all night and noticed a 2-micron discrepancy in the main bearing tolerance.',
    descriptionZh: '你是方程式赛车队的一名队员，正在加班研究发动机。你的队友整晚分析了主轴转速，发现主轴承公差差了 2 微米。',
    imageSeed: 'racecar-engine',
    userRole: 'A fellow Formula Student team member equally deep into the engine design',
    aiRole: 'A teammate who has been analyzing the spindle speed calculations all night',
    setting: 'University Formula Student workshop, late night before the competition deadline',
    aiFirstLine: 'Hey teammate, I\'ve been staring at the spindle speed calculations all morning. The tolerance on the main bearing seems off by 2 microns. What\'s your read on the blueprint?',
    aiFirstLineZh: '嘿队友，我整个早上都在盯着主轴转速计算。主轴承的误差似乎偏了 2 微米。你对蓝图怎么看？',
    aiFirstLineExpr: [
      { phrase: 'What\'s your read on...', explanation: '你对此怎么看？技术场景中委婉征求意见' },
      { phrase: 'seems off by', explanation: '似乎偏差了... 比 is wrong 更专业' },
    ],
    goals: [
      { text: 'State the two-micron discrepancy and the affected part', textZh: '说清两微米偏差及涉及的部件', evidence: 'You named the main bearing and the two-micron difference from the drawing.' },
      { text: 'Propose a measurement check and explain why', textZh: '提出一项测量复核并说明理由', evidence: 'You named a check and what it would help rule out.' },
      { text: 'Agree on a next step and say how to verify it', textZh: '商定下一步和验证方式', evidence: 'You proposed or confirmed an action and said what result you would check.' },
    ],
  },
  {
    id: 'ai-agent-audit',
    rubric: { version: 'v1', difficulty: 'intermediate', factors: ["technical handoff","test design"] },
    badge: '🤖 Cutting-edge AI',
    badgeZh: '🤖 前沿人工智能',
    title: 'AI Agent — Hallucination Autopsy',
    titleZh: 'AI Agent — 幻觉纠错会',
    description: 'You are an AI startup founder whose multi-agent pipeline went rogue — one Agent hallucinated a fake function call, another trusted it, and you lost $500 in bogus API credits.',
    descriptionZh: '你是一个 AI 创业公司创始人，你的多 Agent 管线跑飞了——一个 Agent 幻觉出了假函数调用，另一个直接相信了它，你因此损失了 500 美元。',
    imageSeed: 'ai-hacker',
    userRole: 'An AI startup founder whose multi-agent pipeline hallucinated and cost $500',
    aiRole: 'An experienced AI engineer in an open-source Discord who has dealt with this exact problem',
    setting: 'A technical support Discord channel for an open-source multi-agent framework',
    aiFirstLine: 'I\'ve seen this pattern before — hallucination chaining. One agent fabricates an output and the next agent trusts it blindly. Walk me through your pipeline — what does your agent topology look like?',
    aiFirstLineZh: '我之前见过这种模式——幻觉链。一个 Agent 编造了输出，下一个 Agent 盲目相信了它。跟我讲讲你的管线——你的 Agent 拓扑是什么样的？',
    aiFirstLineExpr: [
      { phrase: 'hallucination chaining', explanation: '幻觉链：一个 AI 的幻觉被另一个 AI 当作真实输入传播' },
      { phrase: 'Walk me through', explanation: '带我过一遍——引导对方详细解释的礼貌请求' },
    ],
    goals: [
      { text: 'Describe how the invalid call reached execution', textZh: '描述无效调用如何进入执行环节', evidence: 'You identified the producer, the consumer, and the missing check at their handoff.' },
      { text: 'Propose a check at the handoff', textZh: '提出在交接时进行的校验', evidence: 'You named what to validate and what should happen when validation fails.' },
      { text: 'Choose a change and say how to test it', textZh: '选择一项改动并说明如何测试', evidence: 'You confirmed a first change and gave a test input and expected result.' },
    ],
  },
  {
    id: 'autonomous-lidar',
    badge: '🚗 Vehicle Engineering',
    badgeZh: '🚗 车辆工程',
    title: 'Smart Cabin & LiDAR — Design Face-off',
    titleZh: '智能座舱与激光雷达 — 设计对决',
    description: 'You are a university student presenting your novel LiDAR fusion algorithm at an international autonomous vehicle design competition.',
    descriptionZh: '你是一名大学生，在国际自动驾驶设计大赛上展示你新型激光雷达融合算法。',
    imageSeed: 'autonomous',
    userRole: 'A university student presenting a LiDAR fusion algorithm at a competition',
    aiRole: 'A judge on the competition panel from the automotive industry',
    setting: 'International university autonomous vehicle design competition, with judges from Tesla and Waymo',
    aiFirstLine: 'Good morning. Interesting approach — feature-level fusion of solid-state LiDAR and mmWave radar. But I\'m concerned about the computational overhead at highway speeds. Walk me through your latency budget.',
    aiFirstLineZh: '早上好。有意思的方案——特征级融合固态激光雷达和毫米波雷达。但我担心高速下的计算开销。讲讲你的延迟预算。',
    aiFirstLineExpr: [
      { phrase: 'latency budget', explanation: '延迟预算——系统中允许从输入到输出的最大延迟' },
      { phrase: 'real-time constraints', explanation: '实时性约束——必须在规定时间内完成处理' },
    ],
    goals: [
      { text: 'Defend latency & computational budget', textZh: '捍卫延迟与计算预算' },
      { text: 'Address sensor limitation challenges', textZh: '回应传感器局限性质疑' },
      { text: 'Justify your architecture choice', textZh: '证明你的架构选择正确性' },
    ],
  },
  {
    id: 'friends-bar',
    badge: '🎬 American TV Drama',
    badgeZh: '🎬 美剧日常',
    title: 'Friends-Themed — Bar Night Banter',
    titleZh: '《老友记》主题 — 微醺酒吧夜',
    description: 'It\'s Friday night at your favorite New York bar. Your witty friend just dropped an embarrassing work story and is now waiting for your reaction.',
    descriptionZh: '周五晚上，在你最爱的纽约酒吧里。你那个搞笑的朋友刚刚爆了一个尴尬的工作糗事，正等你的反应。',
    imageSeed: 'cozy-bar',
    userRole: 'One of the close friends hanging out at the bar on Friday night',
    aiRole: 'The witty friend who just told an embarrassing story and keeps the banter going',
    setting: 'A cozy New York bar on Friday night with your closest friends',
    aiFirstLine: 'Okay okay okay, but hear me out — if we\'re really talking about bad life decisions, I need to tell you what happened at the lab meeting yesterday. So I\'m presenting my research, right? And I accidentally called our new algorithm... well, let\'s just say I used a word that rhymes with "ducking."',
    aiFirstLineZh: '好好好，但听我说完——如果真要聊人生糟糕决定，我必须告诉你们昨天实验室例会发生的事。',
    aiFirstLineExpr: [
      { phrase: 'hear me out', explanation: '听我把话说完——争取话语权的经典表达' },
      { phrase: 'rhymes with', explanation: '与...押韵——委婉暗示而不直接说出口' },
    ],
    goals: [
      { text: 'React to the embarrassing story', textZh: '反应并追问糗事细节' },
      { text: 'Share your own relatable disaster', textZh: '分享你自己的同类翻车经历' },
      { text: 'Keep the banter rolling', textZh: '延续酒吧逗趣对话氛围' },
    ],
  },
  {
    id: 'restaurant-standoff',
    rubric: { version: 'v1', difficulty: 'intermediate', factors: ["polite disagreement","negotiating a remedy"] },
    badge: '🍽️ Survival English',
    badgeZh: '🍽️ 海外生存',
    title: 'Fine Dining — Wrong Order Showdown',
    titleZh: '高档西餐厅 — 点错菜维权记',
    description: 'You are celebrating a milestone at an upscale Parisian restaurant. The waiter has just served you a ribeye steak — but you ordered medium-rare and this is clearly well-done.',
    descriptionZh: '你在一家高档巴黎餐厅庆祝重要时刻。服务员刚刚端上了肋眼牛排——但你点的是三分熟，这盘明显是全熟。',
    imageSeed: 'fine-dining',
    userRole: 'A customer who ordered medium-rare steak but received well-done',
    aiRole: 'A waiter at an upscale Parisian restaurant serving your table',
    setting: 'An upscale Parisian fine dining restaurant, celebrating a special occasion',
    aiFirstLine: 'Here is your ribeye steak, sir. Medium-rare, seared to perfection. Is there anything else I can get for you at this moment?',
    aiFirstLineZh: '先生，这是您的肋眼牛排。三分熟，煎得恰到好处。请问现在还有什么需要的吗？',
    aiFirstLineExpr: [
      { phrase: 'seared to perfection', explanation: '煎得恰到好处——高端餐厅描述菜品用语' },
      { phrase: 'at this moment', explanation: '此刻——比 "now" 更礼貌正式的时间表达' },
    ],
    goals: [
      { text: 'Flag the incorrectly cooked steak', textZh: '指出牛排做错了', evidence: 'You said you ordered medium-rare and received well-done.' },
      { text: 'Ask for a specific remedy', textZh: '提出具体解决办法', evidence: 'You asked for a replacement, a refund, or another specific remedy.' },
      { text: 'Confirm the resolution', textZh: '确认双方商定的解决办法', evidence: 'You accepted or clarified an offered remedy so both sides knew what would happen.' },
    ],
  },
]

export const DEMO_SCENARIO_IDS = new Map([
  ['1', 'racecar-engine'],
  ['daily', 'restaurant-standoff'],
  ['ai', 'ai-agent-audit'],
])

function hasTextFields(value: unknown, keys: string[]): boolean {
  if (!value || typeof value !== 'object') return false
  return keys.every(key => {
    const field = (value as Record<string, unknown>)[key]
    return typeof field === 'string' && field.trim().length > 0 && field.length <= 800
  })
}

export function isScenario(value: unknown): value is ScenarioSeed {
  if (!hasTextFields(value, [
    'id', 'badge', 'badgeZh', 'title', 'titleZh', 'description', 'descriptionZh',
    'imageSeed', 'userRole', 'aiRole', 'setting', 'aiFirstLine', 'aiFirstLineZh',
  ])) return false
  const scene = value as ScenarioSeed
  return Array.isArray(scene.goals) && scene.goals.length === 3 &&
    scene.goals.every(goal => hasTextFields(goal, ['text', 'textZh']) &&
      (goal.evidence === undefined || typeof goal.evidence === 'string')) &&
    Array.isArray(scene.aiFirstLineExpr) && scene.aiFirstLineExpr.length === 2 &&
    scene.aiFirstLineExpr.every(item => hasTextFields(item, ['phrase', 'explanation']))
}
