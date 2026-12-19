'use client'

import { topicBrief } from '@/domain/coach/rehearsal'
import { PracticeHistory, SavePractice } from './history'
import type { Adjustment, Review } from '@/domain/coach/memory'
import type { Decision } from '@/domain/coach/agent'
import { assessPractice, outcomes } from '@/domain/coach/assessment'
import { useState, useRef, useEffect, useCallback } from 'react'
import { DEMO_SCENARIO_IDS, SEED_SCENARIOS, type ScenarioSeed } from '@/domain/coach/scenarios'
import { useRouter } from 'next/navigation'
import { formatPracticeRate, summarizePractice, type PracticeOpportunity } from './practice-metrics'

/* ================================================================
   Types
   ================================================================ */
interface Message {
  id: string
  role: 'user' | 'ai'
  text: string
  translation?: string
}

interface AuditItem {
  type: string
  wrong: string
  correct: string
  why: string
}

interface NativeUpgrade {
  expression: string
  why: string
}

interface CorrectionsData {
  hasError: boolean
  original: string
  optimized: string
  auditDetails: AuditItem[]
  nativeUpgrade: NativeUpgrade | null
}

interface HintsData {
  pillars: string[]
  vocabulary: string[]
}

function finishPractice(id: string, issues: string[]) {
  let closed = closeForSummary(id, issues)
  return async () => {
    if (!await closed) closed = closeForSummary(id, issues)
    return closed
  }
}

async function closeForSummary(id: string, issues: string[]) {
  try {
    const response = await fetch('/api/coach', {
      method: 'DELETE', keepalive: true,
      headers: { 'x-coach-session': id, 'x-coach-finish': '1', 'x-coach-issues': issues.join(',') },
    })
    return response.ok
  } catch {
    return false
  }
}

function getDemoScenarioId() {
  return DEMO_SCENARIO_IDS.get(new URLSearchParams(window.location.search).get('demo') ?? '')
}

/* ---- TTS ---- */
function speak(text: string, onEnd?: () => void) {
  if (!window.speechSynthesis) return
  window.speechSynthesis.cancel()
  const clean = text.replace(/\p{Emoji}/gu, '').trim()
  if (!clean) return
  const utterance = new SpeechSynthesisUtterance(clean)
  utterance.lang = 'en-US'
  utterance.rate = 0.95
  utterance.pitch = 1.0
  const voices = window.speechSynthesis.getVoices()
  const enVoice = voices.find((v) => v.lang.startsWith('en'))
  if (enVoice) utterance.voice = enVoice
  if (onEnd) utterance.onend = onEnd
  window.speechSynthesis.speak(utterance)
}

/* ---- SVG Icons ---- */
function MicIcon({ active }: { active: boolean }) {
  return (
    <svg className={`h-5 w-5 ${active ? 'text-rose-500' : 'text-stone-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
    </svg>
  )
}

function SendIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
    </svg>
  )
}

function TranslateIcon() {
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 01-3.827-5.802" />
    </svg>
  )
}


/* ================================================================
   Page Component
   ================================================================ */
export default function CoachPage() {
  const router = useRouter()
  /* ---- State ---- */
  const [messages, setMessages] = useState<Message[]>([])
  const [inputText, setInputText] = useState('')
  const [scenario, setScenario] = useState<ScenarioSeed | null>(null)
  const [isListening, setIsListening] = useState(false)
  const [isFinalizingVoice, setIsFinalizingVoice] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [sessionStarted, setSessionStarted] = useState(false)
  const [showChinese, setShowChinese] = useState(false)
  const [heroKey, setHeroKey] = useState(0)
  const [showHints, setShowHints] = useState(false)
  const [nextHints, setNextHints] = useState<HintsData>({ pillars: [], vocabulary: [] })
  const [corrections, setCorrections] = useState<CorrectionsData | null>(null)
  // missionProgress removed — goals shown as static reference
  const [isLoading, setIsLoading] = useState(false)
  const [sessionCompleteReason, setSessionCompleteReason] = useState('')
  const [isSessionComplete, setIsSessionComplete] = useState(false)
  const [showFinishSuggestion, setShowFinishSuggestion] = useState(false)
  const [showEmojiPicker, setShowEmojiPicker] = useState(false)
  const [showOverlay, setShowOverlay] = useState(false)
  const [translatedIds, setTranslatedIds] = useState<Set<string>>(new Set())
  const toggleTranslate = useCallback((id: string) => {
    setTranslatedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  /* ---- Scene Generator state ---- */
  const [isGenerating, setIsGenerating] = useState(false)
  const [generateError, setGenerateError] = useState('')
  const [searchPrompt, setSearchPrompt] = useState('')

  /* ---- Recommendations ---- */
  interface RecommendItem {
    badge: string; badgeZh: string; title: string; prompt: string
  }
  const [recommendations, setRecommendations] = useState<RecommendItem[]>([])
  const [recsLoading, setRecsLoading] = useState(false)
  const [practicedTags, setPracticedTags] = useState<string[]>([])
  const updatePracticedTags = useCallback((tags: string[]) => {
    setPracticedTags(tags)
    if (typeof window !== 'undefined') localStorage.setItem('coach_practiced_tags', JSON.stringify(tags))
  }, [])
  const practicedTagsRef = useRef(practicedTags)
  useEffect(() => { practicedTagsRef.current = practicedTags }, [practicedTags])

  const setRecsWithCache = useCallback((recs: RecommendItem[]) => {
    setRecommendations(recs)
    if (typeof window !== 'undefined') localStorage.setItem('coach_recommendations', JSON.stringify(recs))
  }, [])

  const [agent, setAgent] = useState(false)
  const [story, setStory] = useState<{result: string; evidence?: string}>()
  const [progress, setProgress] = useState<{goal: number; state: string; turn: number}[]>([])
  function goalStatus(index: number) {
    const observation = progress.find(item => item.goal === index + 1)
    if (!observation || !agent || !scenario?.mode) return null
    const labels = new Map([
      ['partial', showChinese ? '部分完成' : 'In progress'],
      ['met', showChinese ? '已达成' : 'Met'],
      ['reopened', showChinese ? '重新讨论' : 'Reopened'],
    ])
    return <small className="block text-teal-700">
      {showChinese ? 'AI 初判' : 'AI estimate'} · {labels.get(observation.state)} · {observation.turn}
    </small>
  }
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [dismissedTurn, setDismissedTurn] = useState(0)
  const currentDecision = decisions.at(-1)
  const [demoMode, setDemoMode] = useState(false)
  const [feedbackUnavailable, setFeedbackUnavailable] = useState(false)
  const [lost, setLost] = useState<Message | null>(null)
  const [replyError, setReplyError] = useState('')
  const [issues, setIssues] = useState<string[]>([])
  const noteIssue = useCallback((issue: string) => {
    setIssues(previous => previous.includes(issue) ? previous : [...previous, issue])
  }, [])
  const [interrupted, setInterrupted] = useState(false)
  const [context, setContext] = useState({ background: '', familiarity: '', obstacle: '' })
  const [summaryId, setSummaryId] = useState('')
  const [ready, setReady] = useState<(() => Promise<boolean>) | null>(null)
  const [preference, setPreference] = useState<{ scene: string; adjustment?: Adjustment; focus?: number }>()
  const adjustment = preference?.scene === scenario?.id ? preference?.adjustment : undefined
  const [taskResult, setTaskResult] = useState('not-assessed')
  const [metrics, setMetrics] = useState(() => summarizePractice([]))
  const sessionId = useRef('')
  const opportunities = useRef(new Map<string, PracticeOpportunity>())
  const hintActions = useRef({ opened: false, selected: false, accessible: false, fullSentence: false })
  const chatEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const voiceCapture = useRef<{ recognition: SpeechRecognition; stop: () => void } | null>(null)
  const messagesRef = useRef<Message[]>([])
  useEffect(() => { messagesRef.current = messages }, [messages])
  const recsAbortRef = useRef<AbortController | null>(null)

  // Remember access even if a learner rotates back to a narrow viewport.
  useEffect(() => {
    if (!sessionStarted || isSessionComplete || (!nextHints.pillars.length && !nextHints.vocabulary.length)) return
    const wide = window.matchMedia('(min-width: 768px)')
    const observe = () => {
      if (wide.matches && !document.hidden) hintActions.current.accessible = true
    }
    observe()
    wide.addEventListener('change', observe)
    document.addEventListener('visibilitychange', observe)
    return () => {
      wide.removeEventListener('change', observe)
      document.removeEventListener('visibilitychange', observe)
    }
  }, [sessionStarted, isSessionComplete, nextHints])

  /* ---- Abort recommendations on unmount ---- */
  useEffect(() => { return () => recsAbortRef.current?.abort() }, [])

  const isSendingRef = useRef(false)

  /* ---- Hydration-safe ---- */
  useEffect(() => {
    const demoId = getDemoScenarioId()
    setAgent(new URLSearchParams(window.location.search).get('agent') === '1')
    setDemoMode(Boolean(demoId))
    setScenario(SEED_SCENARIOS.find(seed => seed.id === demoId) ??
      SEED_SCENARIOS[Math.floor(Math.random() * SEED_SCENARIOS.length)])
  }, [])

  const fetchRecommendations = useCallback((tags: string[], count?: number, excludeTitles?: string[]) => {
    if (getDemoScenarioId()) return Promise.resolve()
    recsAbortRef.current?.abort()
    const controller = new AbortController()
    recsAbortRef.current = controller

    setRecsLoading(true)
    return fetch('/api/scene/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ practicedTags: tags, count: count ?? 4, excludeTitles }),
      signal: controller.signal,
    })
      .then((r) => r.json())
      .then((data) => { if (data.recommendations) setRecsWithCache(data.recommendations) })
      .catch(() => {})
      .finally(() => { if (recsAbortRef.current === controller) setRecsLoading(false) })
  }, [setRecsWithCache])

  const [recsKey, setRecsKey] = useState(0)
  const refreshRecommendations = useCallback(() => {
    fetchRecommendations(practicedTags, 4, recommendations.map((r) => r.title)).then(() => setRecsKey((k) => k + 1))
  }, [practicedTags, fetchRecommendations, recommendations])

  /* ---- Hydrate from localStorage ---- */
  useEffect(() => {
    if (getDemoScenarioId()) return
    let cachedRecs: RecommendItem[] = []
    let cachedTags: string[] = []
    try {
      const recsRaw = localStorage.getItem('coach_recommendations')
      if (recsRaw) cachedRecs = JSON.parse(recsRaw)
      const tagsRaw = localStorage.getItem('coach_practiced_tags')
      if (tagsRaw) cachedTags = JSON.parse(tagsRaw)
    } catch {}
    if (cachedRecs.length > 0) setRecsWithCache(cachedRecs)
    setPracticedTags(cachedTags)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ---- Auto-scroll ---- */
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  /* ---- Generate Scenario ---- */
  const generateScenario = useCallback(async (prompt: string, reference?: ScenarioSeed | null) => {
    if (getDemoScenarioId() || !prompt.trim() || isGenerating) return
    setIsGenerating(true)
    setGenerateError('')
    try {
      const res = await fetch('/api/scene/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: prompt.trim(), reference, agent }),
      })
      if (!res.ok) {
        let detail = ''
        try { const e = await res.json(); detail = e.detail || e.error || '' } catch {}
        throw new Error(detail || `Generation failed: ${res.status}`)
      }
      const data = await res.json()
      setPreference(undefined)
      setScenario(data as ScenarioSeed)
      setShowChinese(false)
      setHeroKey((k) => k + 1)
      setSearchPrompt('')
      /* Track this generated theme */
      const newBadge = ((data as ScenarioSeed).badge || '').match(/[A-Za-z\s]+/)
      const newTag = newBadge ? newBadge[0].trim() : ''
      const currentTags = practicedTagsRef.current
      const updatedTags = newTag ? [newTag, ...currentTags.filter((t) => t !== newTag)].slice(0, 20) : currentTags
      if (newTag) updatePracticedTags(updatedTags)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Generation failed'
      setGenerateError(msg)
      console.error('[generate] Error:', msg)
    } finally {
      setIsGenerating(false)
    }
  }, [agent, isGenerating, updatePracticedTags])

  /* ---- Start session ---- */
  const startScenario = useCallback(() => {
    if (!scenario) return
    setSessionCompleteReason('')
    setLost(null)
    sessionId.current = crypto.randomUUID()
    isSendingRef.current = false
    opportunities.current.clear()
    hintActions.current = { opened: false, selected: false, accessible: false, fullSentence: false }
    setReplyError('')
    setVoiceError('')
    setFeedbackUnavailable(false)
    setContext({ background: '', familiarity: '', obstacle: '' })
    setDismissedTurn(0)
    setDecisions([])
    setStory(undefined)
    setProgress([])
    setIssues([])
    setInterrupted(false)
    setSummaryId('')
    setReady(null)
    setTaskResult('not-assessed')
    setShowFinishSuggestion(false)
    setSessionStarted(true)
    setShowHints(false)
    setShowChinese(false)
    setNextHints({ pillars: [], vocabulary: [] })
    setCorrections(null)
    setIsLoading(false)
    setIsSessionComplete(false)
    setShowOverlay(false)
    const aiMsg: Message = {
      id: crypto.randomUUID(), role: 'ai', text: scenario.aiFirstLine,
      translation: scenario.aiFirstLineZh,
    }
    setMessages([aiMsg])
    setIsSpeaking(true)
    speak(scenario.aiFirstLine, () => setIsSpeaking(false))
    setTimeout(() => inputRef.current?.focus(), 500)
  }, [scenario])

  /* ---- API call ---- */
  const sendMessage = useCallback(async (text: string) => {
    if (!text.trim() || !sessionStarted || isSessionComplete || !scenario || isLoading) return
    if (isSendingRef.current) return
    isSendingRef.current = true
    const activeSession = sessionId.current
    const priorMessages = messagesRef.current
    const priorReply = priorMessages.at(-1)
    let opportunity: PracticeOpportunity | undefined
    if (priorReply?.role === 'ai') {
      const id = activeSession + '/' + priorReply.id
      const haveHints = nextHints.pillars.length > 0 || nextHints.vocabulary.length > 0
      const availability = priorMessages.length === 1 ? 'opening'
        : feedbackUnavailable ? 'feedback-unavailable'
        : !haveHints ? 'empty'
        : window.matchMedia('(min-width: 768px)').matches || hintActions.current.accessible || hintActions.current.opened
          ? 'available' : 'compact-screen'
      const prior = opportunities.current.get(id)
      opportunity = {
        id, availability: prior?.availability === 'available' ? 'available' : availability,
        opened: Boolean(prior?.opened || hintActions.current.opened),
        fullSentence: hintActions.current.fullSentence,
        selected: Boolean(prior?.selected || hintActions.current.selected),
        autoShown: Boolean(currentDecision?.card),
      }
    }
    setReplyError('')
    setVoiceError('')
    setShowHints(false)

    const userMsg: Message = lost ?? { id: crypto.randomUUID(), role: 'user', text: text.trim() }
    let confirmed = false
    const stop = (reason: string) => {
      setMetrics(summarizePractice(opportunities.current.values()))
      setSessionCompleteReason(reason)
      setIsSessionComplete(true)
    }
    setMessages((prev) => [...prev, userMsg])
    setInputText('')
    setIsLoading(true)

    try {
      const allMessages = [...priorMessages, userMsg]
      const res = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent, preference: !!adjustment, opportunity, replayOnly: Boolean(lost), sessionId: activeSession, messages: allMessages, scenario, demo: Boolean(getDemoScenarioId()) }),
      })

      const data = await res.json()
      if (sessionId.current !== activeSession) return
      setLost(null)
      confirmed = res.status === 502 && typeof data.stopped === 'boolean' || data.replyUnavailable === true
      if (res.status === 409 || res.status === 413 || res.status === 400) {
        if (sessionId.current !== activeSession) return
        setMessages(priorMessages)
        setInputText(userMsg.text)
        if (res.status === 409) {
          setInterrupted(true)
          noteIssue('Session expired or changed')
          stop('Practice changed or expired. Go back and restart.')
        }
        else setReplyError('Please shorten your reply.')
        return
      }
      if (data.stopped && (!res.ok || data.replyUnavailable)) {
        setMessages(priorMessages)
        setInputText(userMsg.text)
        setInterrupted(true)
        noteIssue('Reply limit reached')
        stop('Practice limit reached. Your last message was not answered.')
        return
      }
      if (!res.ok) throw new Error('Coach reply unavailable')
      if (data.replyUnavailable || typeof data.aiReply !== 'string' || !data.aiReply.trim()) {
        throw new Error('Coach reply unavailable')
      }
      if (sessionId.current !== activeSession) return

      const aiMsg: Message = {
        id: crypto.randomUUID(), role: 'ai', text: data.aiReply,
        translation: data.translationZh || '',
      }

      if (data.summaryId) setSummaryId(data.summaryId)
      if (agent && data.story) {
        setStory(data.story)
        setShowFinishSuggestion(['achieved', 'cancelled', 'impasse'].includes(data.story.result))
      }
      if (agent && data.goalProgress) setProgress(data.goalProgress)
      if (agent) setDecisions(previous => data.decision ? [...previous, data.decision] : previous)
      if (opportunity) opportunities.current.set(opportunity.id, opportunity)
      if (data.feedbackStatus === 'unavailable') noteIssue('Feedback unavailable')
      setMessages((prev) => [...prev, aiMsg])
      hintActions.current = { opened: false, selected: false, accessible: false, fullSentence: false }
      setFeedbackUnavailable(data.feedbackStatus === 'unavailable')
      setCorrections(data.corrections ?? null)
      setNextHints(data.nextHints ?? { pillars: [], vocabulary: [] })


      /* — Session completion (user decides when to end) — */
      confirmed = true
      if (data.stopped) {
        const ensureFinished = finishPractice(activeSession, issues)
        setReady(() => ensureFinished)
        stop('Practice limit reached.')
      }
      else if (data.isFinished) {
        setShowFinishSuggestion(true)
      } else {
        const turnCount = Math.floor((allMessages.length) / 2) + 1
        if (turnCount >= 8) {
          setShowFinishSuggestion(true)
        }
      }

      setIsSpeaking(true)
      try {
        speak(data.aiReply, () => setIsSpeaking(false))
      } catch {
        setIsSpeaking(false)
      }
    } catch {
      if (sessionId.current !== activeSession) return
      setMessages(priorMessages)
      setInputText(current => current || userMsg.text)
      noteIssue(confirmed || getDemoScenarioId() ? 'Reply failed' : 'Connection interrupted')
      if (!confirmed && !getDemoScenarioId()) {
        setLost(userMsg)
        setReplyError('Connection interrupted. Send again to retrieve this reply without a new model call.')
      } else setReplyError('Reply unavailable. You can retry your message.')
    } finally {
      if (sessionId.current === activeSession) {
        setIsLoading(false)
        isSendingRef.current = false
      }
    }
  }, [sessionStarted, isSessionComplete, scenario, isLoading, nextHints, feedbackUnavailable, lost, noteIssue, agent, currentDecision, adjustment, issues])

  /* ---- Track practiced tags on session end ---- */
  const prevCompleteRef = useRef(false)
  useEffect(() => {
    if (isSessionComplete && !prevCompleteRef.current && scenario && !getDemoScenarioId()) {
      const existingTags = [...practicedTags]
      const badgeMatch = scenario.badge.match(/[A-Za-z\s]+/)
      const tag = badgeMatch ? badgeMatch[0].trim() : scenario.title.toLowerCase().slice(0, 20)
      const updated = [tag, ...existingTags.filter((t) => t !== tag)].slice(0, 20)
      updatePracticedTags(updated)
    }
    prevCompleteRef.current = isSessionComplete
  }, [isSessionComplete, scenario, practicedTags, updatePracticedTags])
  const toggleHints = useCallback(() => {
    if (isSendingRef.current) return
    if (!showHints && (nextHints.pillars.length || nextHints.vocabulary.length)) hintActions.current.opened = true
    setShowHints(!showHints)
  }, [showHints, nextHints])

  function selectHint(hint: string, fullSentence = false) {
    if (lost || isSessionComplete || isSendingRef.current || voiceCapture.current) return
    hintActions.current.selected = true
    hintActions.current.fullSentence ||= fullSentence
    setInputText(hint)
    setShowHints(false)
    setTimeout(() => inputRef.current?.focus(), 100)
  }

  /* ---- Speech Recognition ---- */
  function toggleListening() {
    if (isSessionComplete || isSendingRef.current) return
    const current = voiceCapture.current
    if (current) {
      current.stop()
      return
    }

    const API = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!API) {
      noteIssue('Voice unavailable')
      setVoiceError('Voice input is unavailable in this browser. You can type your reply.')
      return
    }

    let recognition: SpeechRecognition
    try {
      recognition = new API()
    } catch {
      noteIssue('Voice unavailable')
      setVoiceError('Could not start voice input. Try the microphone again or type your reply.')
      return
    }
    const draft = inputText
    let confirmedText = ''
    let hasInterimText = false
    let stopRequested = false
    const withDraft = (transcript: string) =>
      transcript ? [draft.trim(), transcript].filter(Boolean).join(' ') : draft

    recognition.lang = 'en-US'
    recognition.continuous = true
    recognition.interimResults = true

    const finish = () => {
      voiceCapture.current = null
      setIsListening(false)
      setIsFinalizingVoice(false)
      setInputText(withDraft(confirmedText))
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      if (voiceCapture.current?.recognition !== recognition) return
      const confirmed: string[] = []
      const preview: string[] = []
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i]
        const transcript = result[0]?.transcript.trim()
        if (!transcript) continue
        const chunks = result.isFinal ? confirmed : preview
        chunks.push(transcript)
      }
      confirmedText = confirmed.join(' ')
      hasInterimText = preview.length > 0
      setInputText(withDraft([...confirmed, ...preview].join(' ')))
    }
    recognition.onend = () => {
      if (voiceCapture.current?.recognition !== recognition) return
      finish()
      if (!confirmedText) {
        noteIssue('No speech')
        setVoiceError('No speech was transcribed. Try the microphone again or type your reply.')
      } else if (hasInterimText) {
        noteIssue('Incomplete transcription')
        setVoiceError('Transcription was incomplete. Review your draft or try the microphone again.')
      } else if (stopRequested) {
        void sendMessage(withDraft(confirmedText))
      }
    }
    recognition.onerror = (event) => {
      if (voiceCapture.current?.recognition !== recognition) return
      finish()
      noteIssue('Voice interrupted')
      setVoiceError(event.error === 'not-allowed' || event.error === 'service-not-allowed'
        ? 'Microphone access was blocked. Check your browser permissions or type your reply.'
        : 'Voice input was interrupted. Try the microphone again or type your reply.')
    }

    voiceCapture.current = {
      recognition,
      stop() {
        if (stopRequested) return
        stopRequested = true
        setIsFinalizingVoice(true)
        try {
          recognition.stop()
        } catch {
          finish()
          recognition.abort()
          noteIssue('Voice interrupted')
          setVoiceError('Could not finish voice input. Try the microphone again or type your reply.')
        }
      },
    }
    setVoiceError('')
    setIsListening(true)
    setShowEmojiPicker(false)
    window.speechSynthesis?.cancel()
    setIsSpeaking(false)
    try {
      recognition.start()
    } catch {
      finish()
      noteIssue('Voice unavailable')
      setVoiceError('Could not start voice input. Try the microphone again or type your reply.')
    }
  }

  const abortVoice = useCallback(() => {
    const current = voiceCapture.current
    voiceCapture.current = null
    current?.recognition.abort()
  }, [])

  useEffect(() => {
    return () => { abortVoice(); window.speechSynthesis?.cancel() }
  }, [abortVoice])

  function endVoiceInput() {
    abortVoice()
    setIsListening(false)
    setIsFinalizingVoice(false)
    setVoiceError('')
    setInputText('')
  }

  function releasePractice() {
    if (sessionId.current && !getDemoScenarioId()) {
      void fetch('/api/coach', {
        method: 'DELETE',
        headers: { 'x-coach-session': sessionId.current },
        keepalive: true,
      }).catch(() => {})
    }
    sessionId.current = ''
  }

  function resetPractice() {
    endVoiceInput()
    releasePractice()
    isSendingRef.current = false
    setSessionStarted(false)
    setPreference(undefined)
    setMessages([])
    setCorrections(null)
    setShowChinese(false)
    setShowHints(false)
    setNextHints({ pillars: [], vocabulary: [] })
    setIsLoading(false)
    setIsSessionComplete(false)
    setShowFinishSuggestion(false)
    setShowOverlay(false)
    window.speechSynthesis?.cancel()
    setIsSpeaking(false)
  }

  const handleSubmit = useCallback((e?: React.FormEvent) => {
    e?.preventDefault()
    if (!sessionStarted || isSessionComplete || voiceCapture.current) return
    void sendMessage(inputText)
    setShowEmojiPicker(false)
  }, [sessionStarted, isSessionComplete, inputText, sendMessage])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit() }
  }, [handleSubmit])

/* ---- Theme-based gradient + decorative pattern ---- */
interface ThemeStyle {
  gradient: string
  accent: string
  dotColor: string
  emoji: string
  circles: { bg: string; size: string; top?: string; left?: string; right?: string; bottom?: string }[]
}

const THEME_STYLES: [RegExp, ThemeStyle][] = [
  [/engine|mechanical|racecar|spindle|bearing|formula student/i, {
    gradient: 'linear-gradient(145deg, #E8D5C0, #D4B89A, #C4A68A)',
    accent: '#C48050', dotColor: 'rgba(196,128,80,0.10)',
    emoji: '🔧',
    circles: [
      { bg: 'rgba(196,128,80,0.10)', size: '300px', top: '-80px', left: '-80px' },
      { bg: 'rgba(196,128,80,0.06)', size: '200px', bottom: '-40px', right: '-40px' },
    ],
  }],
  [/ai |artificial intelligence|agent|hallucination|pipeline|discord|hacker|startup/i, {
    gradient: 'linear-gradient(145deg, #D0D8F0, #B8C4EA, #A0B0E0)',
    accent: '#5A7AD8', dotColor: 'rgba(90,122,216,0.08)',
    emoji: '🤖',
    circles: [
      { bg: 'rgba(90,122,216,0.08)', size: '300px', top: '-60px', right: '-60px' },
      { bg: 'rgba(90,122,216,0.05)', size: '220px', bottom: '-50px', left: '-30px' },
    ],
  }],
  [/vehicle|autonomous|lidar|radar|self.?driving|car|sensor|competition/i, {
    gradient: 'linear-gradient(145deg, #C4D4E8, #A8C0D8, #8EAEC8)',
    accent: '#4A90C8', dotColor: 'rgba(74,144,200,0.08)',
    emoji: '🚗',
    circles: [
      { bg: 'rgba(74,144,200,0.08)', size: '280px', top: '-40px', left: '-40px' },
      { bg: 'rgba(74,144,200,0.05)', size: '200px', bottom: '-30px', right: '-30px' },
    ],
  }],
  [/bar|friends|tv drama|american|banter|friday night|cozy/i, {
    gradient: 'linear-gradient(145deg, #F0E0C8, #E4CEB0, #D8BC9A)',
    accent: '#D4A050', dotColor: 'rgba(212,160,80,0.10)',
    emoji: '🍸',
    circles: [
      { bg: 'rgba(212,160,80,0.10)', size: '300px', top: '-70px', right: '-50px' },
      { bg: 'rgba(212,160,80,0.06)', size: '180px', bottom: '-20px', left: '-20px' },
    ],
  }],
  [/restaurant|dining|steak|waiter|parisian|fine.?dining|order|kitchen|cooking|food|survival/i, {
    gradient: 'linear-gradient(145deg, #F0D0C8, #E4BEB4, #D8ACA0)',
    accent: '#C88060', dotColor: 'rgba(200,128,96,0.10)',
    emoji: '🍽️',
    circles: [
      { bg: 'rgba(200,128,96,0.10)', size: '280px', top: '-50px', left: '-60px' },
      { bg: 'rgba(200,128,96,0.06)', size: '220px', bottom: '-40px', right: '-40px' },
    ],
  }],
  [/medical|hospital|emergency|doctor|nurse|patient|clinic|health/i, {
    gradient: 'linear-gradient(145deg, #C0E0D8, #A8D0C8, #90C0B8)',
    accent: '#48A898', dotColor: 'rgba(72,168,152,0.08)',
    emoji: '🏥',
    circles: [
      { bg: 'rgba(72,168,152,0.08)', size: '260px', top: '-40px', right: '-30px' },
      { bg: 'rgba(72,168,152,0.05)', size: '200px', bottom: '-20px', left: '-20px' },
    ],
  }],
  [/travel|hotel|airport|flight|booking|vacation|tourist|h.tel/i, {
    gradient: 'linear-gradient(145deg, #E8DCC8, #D8CAB0, #C8B89A)',
    accent: '#C89460', dotColor: 'rgba(200,148,96,0.10)',
    emoji: '✈️',
    circles: [
      { bg: 'rgba(200,148,96,0.10)', size: '300px', top: '-60px', left: '-50px' },
      { bg: 'rgba(200,148,96,0.06)', size: '200px', bottom: '-30px', right: '-30px' },
    ],
  }],
  [/meeting|office|business|presentation|negotiation|interview|conference/i, {
    gradient: 'linear-gradient(145deg, #E0D8D0, #D0C8C0, #C0B8B0)',
    accent: '#9A8A6A', dotColor: 'rgba(154,138,106,0.08)',
    emoji: '💼',
    circles: [
      { bg: 'rgba(154,138,106,0.08)', size: '280px', top: '-40px', right: '-40px' },
      { bg: 'rgba(154,138,106,0.05)', size: '200px', bottom: '-30px', left: '-20px' },
    ],
  }],
  [/shopping|mall|store|market|buy|price|refund|exchange/i, {
    gradient: 'linear-gradient(145deg, #F0D8E0, #E4C6D0, #D8B4C0)',
    accent: '#C87890', dotColor: 'rgba(200,120,144,0.10)',
    emoji: '🛍️',
    circles: [
      { bg: 'rgba(200,120,144,0.10)', size: '260px', top: '-30px', left: '-40px' },
      { bg: 'rgba(200,120,144,0.06)', size: '220px', bottom: '-40px', right: '-30px' },
    ],
  }],
  [/school|class|lesson|teacher|student|exam|test|classroom|university|college|study/i, {
    gradient: 'linear-gradient(145deg, #D0E0C8, #B8D0B0, #A0C098)',
    accent: '#6A9A5A', dotColor: 'rgba(106,154,90,0.08)',
    emoji: '📚',
    circles: [
      { bg: 'rgba(106,154,90,0.08)', size: '280px', top: '-50px', right: '-50px' },
      { bg: 'rgba(106,154,90,0.05)', size: '200px', bottom: '-20px', left: '-20px' },
    ],
  }],
]

const DEFAULT_STYLE: ThemeStyle = {
  gradient: 'linear-gradient(145deg, #E0D8D0, #D0C8C0, #C0B8B0)',
  accent: '#B0A090', dotColor: 'rgba(176,160,144,0.08)',
  emoji: '✨',
  circles: [
    { bg: 'rgba(176,160,144,0.08)', size: '260px', top: '-40px', right: '-40px' },
    { bg: 'rgba(176,160,144,0.05)', size: '200px', bottom: '-30px', left: '-20px' },
  ],
}

function pickThemeStyle(scenario: ScenarioSeed): ThemeStyle {
  const haystack = `${scenario.badge} ${scenario.title} ${scenario.setting}`
  for (const [pattern, style] of THEME_STYLES) {
    if (pattern.test(haystack)) return style
  }
  return DEFAULT_STYLE
}

/* ---- Display helpers ---- */
  const themeStyle = scenario ? pickThemeStyle(scenario) : DEFAULT_STYLE
  const displayBadge = scenario ? (showChinese ? scenario.badgeZh : scenario.badge) : ''
  const displayTitle = scenario ? (showChinese ? scenario.titleZh : scenario.title) : ''
  const displayDesc = scenario ? (showChinese ? scenario.descriptionZh : scenario.description) : ''

  /* ---- Hydration guard ---- */
  if (scenario === null) {
    return <div className="bg-[#f6f4ef] h-screen w-screen" />
  }

  const assessment = assessPractice(scenario, messages, interrupted)
  const conflict = taskResult !== 'not-assessed' && assessment.outcome !== 'not-assessed' &&
    assessment.outcome !== taskResult

  /* ============================================================
     RENDER
     ============================================================ */
  return (
    <div className="bg-[#f6f4ef] h-screen w-screen overflow-hidden text-stone-900 flex flex-col relative">

      {sessionStarted && (
        <div className="pointer-events-none fixed inset-0 z-0"
          style={{ background: 'radial-gradient(ellipse 70% 40% at 50% 0%, rgba(200,180,160,0.13), transparent)' }} />
      )}

      <div className="relative z-10 flex flex-col h-full">

        {/* ====== Top Navigation ====== */}
        <header className="shrink-0 w-full px-6 md:px-10 pt-5 pb-3">
          <div className="mx-auto w-full grid grid-cols-[1fr_auto_1fr] items-center">
            <div className="flex justify-start">
              <button onClick={() => {
                if (sessionStarted) {
                  resetPractice()
                } else {
                  router.push('/')
                }
              }}
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 hover:bg-stone-200/80 hover:scale-105 active:scale-[0.95]"
                style={{ backgroundColor: '#F0F0F0', color: '#757575' }}>
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                </svg>
                Back
              </button>
            </div>
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-widest uppercase text-center">AI Coach</h1>
            <div className="flex justify-end items-center gap-3">
              {!sessionStarted && !demoMode && !isGenerating && <PracticeHistory resetSelection={() => setPreference(undefined)} choose={(id, selected, focus) => {
                setScenario(SEED_SCENARIOS.find(item => item.id === id)!)
                setPreference({ scene: id, adjustment: selected, focus })
              }} />}
              {isSpeaking && (
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Speaking
                </span>
              )}
              {sessionStarted && !demoMode && (
                <button onClick={() => {
                  if (!scenario || isGenerating) return
                  resetPractice()
                  generateScenario(`similar to "${scenario.title}" (${scenario.badge}), same theme and difficulty`, scenario)
                }}
                  className="rounded-full px-5 py-2 text-sm font-bold text-white transition-all duration-300 hover:scale-105 hover:shadow-[0_8px_28px_-8px_rgba(38,38,38,0.4)] active:scale-[0.95] shadow-md"
                  style={{ backgroundColor: '#262626' }}>
                  Similar Session →
                </button>
              )}
            </div>
          </div>
        </header>

        {/* ====== Scene Banner (during session) ====== */}
        {sessionStarted && (
          <div className="coach-banner shrink-0 w-full px-6 md:px-10 pb-2">
            <div className="mx-auto max-w-6xl w-full flex items-center gap-3">
              <span className="rounded-full px-3 py-1 text-[11px] font-bold tracking-wide"
                style={{ backgroundColor: '#262626', color: '#FFFFFF' }}>
                {scenario.badge}
              </span>
              <span className="text-[13px] font-medium" style={{ color: '#888888' }}>{scenario.title}</span>
            </div>
          </div>
        )}

        {/* ====== Main Content ====== */}
        {!sessionStarted ? (
          /* -------- HERO -------- */
          <div key={heroKey} className="flex-1 flex min-h-0 overflow-y-auto pb-10">
            <div className="w-full max-w-6xl mx-auto my-auto px-8 md:px-16 flex-1 flex flex-col">

              {adjustment && <p className="mb-2 rounded-lg bg-teal-50 p-2 text-sm text-teal-900">
                {adjustment === 'challenge' && 'Extra constraint · Justify your solution in one sentence.'}
                {adjustment === 'repeat' && 'Same-level practice · Try a different way to express your solution.'}
                {adjustment === 'briefing' && topicBrief(scenario.id)}
                {preference?.focus && <span className="block">Retry goal {preference.focus} · {scenario.goals[preference.focus - 1]?.text}</span>}
                <button onClick={() => setPreference(undefined)} className="ml-2 underline">Skip this time</button>
              </p>}
              {agent && <p className="mb-2 text-sm text-teal-800">Adaptive coaching trial · {scenario.mode ? 'Role · ' + scenario.mode : scenario.rubric ? 'On' : 'Standard practice for this scenario'}</p>}
              {demoMode && <p className="mb-2 text-sm text-stone-600">Offline practice demo · second reply simulates missing feedback.</p>}
              {/* ---- AI Scene Search Bar ---- */}
              <div className="coach-search mb-8 flex items-center gap-3">
                <div className="relative flex-1 flex items-center bg-white/80 backdrop-blur-sm rounded-xl shadow-[0_2px_12px_-4px_rgba(0,0,0,0.06)] border border-stone-200/50 transition-all duration-300 hover:bg-white hover:border-stone-300/60 hover:shadow-[0_8px_28px_-10px_rgba(0,0,0,0.12)] focus-within:bg-white focus-within:border-stone-300/70 focus-within:shadow-[0_4px_20px_-8px_rgba(0,0,0,0.12)]">
                  <input
                    value={searchPrompt}
                    onChange={(e) => setSearchPrompt(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (searchPrompt.trim()) generateScenario(searchPrompt) } }}
                    placeholder='Describe any scenario... 描述你想练习的场景 (e.g. "地铁退票" / "hotel noise complaint")'
                    className="flex-1 bg-transparent px-4 py-3 text-sm text-stone-700 placeholder:text-stone-400 outline-none min-w-0"
                    disabled={demoMode || isGenerating}
                  />
                  <button
                    onClick={() => { if (searchPrompt.trim()) generateScenario(searchPrompt) }}
                    disabled={demoMode || !searchPrompt.trim() || isGenerating}
                    className="shrink-0 mr-1.5 rounded-lg px-4 py-2 text-xs font-semibold tracking-wide transition-all duration-200 disabled:text-stone-300 disabled:bg-transparent bg-slate-900 text-white hover:bg-slate-800 hover:scale-105 hover:shadow-lg active:scale-[0.95] disabled:hover:scale-100 disabled:hover:shadow-none"
                  >
                    {isGenerating ? (
                      <span className="flex items-center gap-1.5">
                        <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                        </svg>
                        Generating...
                      </span>
                    ) : (
                      'Generate ✦'
                    )}
                  </button>
                </div>
                <button
                  onClick={() => generateScenario('surprise me')}
                  disabled={demoMode || isGenerating}
                  className="group shrink-0 bg-stone-200/70 hover:bg-stone-300/70 text-stone-600 rounded-xl px-4 py-3 text-sm font-medium transition-all duration-300 active:scale-[0.97] disabled:opacity-50 flex items-center gap-1.5 hover:scale-105 hover:shadow-md"
                >
                  <span className="inline-block transition-all duration-500 group-hover:rotate-[360deg] group-hover:scale-125">🎲</span>
                  <span className="hidden sm:inline transition-all duration-300 group-hover:tracking-widest group-hover:text-stone-800">Surprise Me</span>
                </button>
              </div>

              {/* ---- Error toast ---- */}
              {generateError && (
                <div className="mb-4 flex items-center gap-2 rounded-xl bg-rose-50/80 border border-rose-200/40 px-4 py-2.5 text-xs text-rose-600">
                  <svg className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
                  </svg>
                  <span>{generateError}</span>
                  <button onClick={() => setGenerateError('')} className="ml-auto text-rose-400 hover:text-rose-600">✕</button>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-12 items-center w-full">
                <div className="flex flex-col items-start">
                  <span className="coach-badge inline-block w-fit rounded-full bg-stone-100 px-4 py-1.5 text-sm font-medium text-stone-500">{displayBadge}</span>
                  <h2 className="coach-title text-3xl md:text-4xl font-black text-slate-950 tracking-tight mt-4">{displayTitle}</h2>
                  <p className="coach-desc text-xl text-slate-700 leading-relaxed tracking-wide max-w-lg mt-6">{displayDesc}</p>
                  <button onClick={() => setShowChinese((v) => !v)}
                    className="coach-cta inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-stone-200/60 hover:bg-stone-200 text-xs text-stone-600 transition-all duration-200 cursor-pointer mt-4 hover:scale-105 active:scale-95">
                    <TranslateIcon />
                    <span>{showChinese ? 'English' : '中文'}</span>
                    <span className="text-stone-300 ml-0.5">🌐</span>
                  </button>
                  <div className="flex items-center gap-4 mt-8">
                    <button onClick={startScenario}
                      className="coach-cta whitespace-nowrap flex items-center justify-center bg-slate-950 text-white rounded-xl px-6 py-3 font-bold tracking-wide shadow-lg transition-all duration-300 hover:bg-slate-800 hover:scale-105 hover:shadow-[0_12px_36px_-8px_rgba(30,30,50,0.35)] active:scale-[0.95] active:shadow-md">
                      Start Immersive Training ⚡
                    </button>
                  </div>
                </div>
                <div style={{ boxShadow: '0 20px 50px rgba(68,64,60,0.18)' }} className="coach-image relative w-full h-[55vh] rounded-2xl overflow-hidden transition-all duration-500 hover:scale-[1.02] hover:shadow-[0_28px_64px_-16px_rgba(68,64,60,0.25)]">
                  <div className="absolute inset-0" style={{ background: themeStyle.gradient }}>
                    {/* Decorative blurred circles */}
                    {themeStyle.circles.map((c, i) => (
                      <div key={i} className="absolute rounded-full blur-3xl"
                        style={{ background: c.bg, width: c.size, height: c.size, top: c.top, left: c.left, right: c.right, bottom: c.bottom }}
                      />
                    ))}
                    {/* Dot pattern overlay */}
                    <div className="absolute inset-0 opacity-40"
                      style={{ backgroundImage: `radial-gradient(circle, ${themeStyle.dotColor} 1px, transparent 1px)`, backgroundSize: '24px 24px' }}
                    />
                    {/* Accent glow line */}
                    <div className="absolute left-8 right-8 top-10 h-px rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${themeStyle.accent}, transparent)`, opacity: 0.4 }} />
                    <div className="absolute left-8 right-8 bottom-10 h-px rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${themeStyle.accent}, transparent)`, opacity: 0.2 }} />
                    {/* Emoji centerpiece */}
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="opacity-70 select-none transition-all duration-500 hover:scale-110 hover:opacity-90" style={{ fontSize: 'clamp(7rem, 16vw, 12rem)', filter: 'drop-shadow(0 8px 32px rgba(0,0,0,0.4))' }}>
                        {themeStyle.emoji}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ---- Recommended For You ---- */}
              <div className="mt-10" style={{ minHeight: recsLoading || recommendations.length === 0 ? '72px' : 'auto' }}>
                <div className="flex items-center gap-2 mb-4">
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-400">Recommended For You</span>
                  <span className="text-[10px] text-stone-300">✨</span>
                  <button onClick={refreshRecommendations} disabled={recsLoading || demoMode}
                    className="flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium text-stone-400 hover:text-stone-600 hover:bg-stone-200/60 transition-all duration-200 active:scale-90 disabled:opacity-40">
                    <svg className={`h-3.5 w-3.5 ${recsLoading ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" />
                    </svg>
                    {recommendations.length ? 'Refresh' : 'Get recommendations'}
                  </button>
                </div>
                <div className="transition-all duration-700 ease-out" style={{ opacity: recsLoading ? 0.3 : 1, transform: recsLoading ? 'translateY(4px)' : 'translateY(0)' }}>
                {recsLoading ? (
                  <div className="flex flex-nowrap gap-3">
                    {[1, 2, 3, 4].map((i) => (
                      <div key={i} className="h-16 w-52 rounded-xl bg-stone-100/60 animate-pulse" style={{ animationDelay: `${i * 0.08}s` }} />
                    ))}
                  </div>
                ) : recommendations.length > 0 ? (
                  <div className="flex flex-nowrap gap-3" key={recsKey}>
                    {recommendations.map((rec, i) => (
                      <button
                        key={i}
                        onClick={() => { if (!isGenerating) generateScenario(rec.prompt) }}
                        disabled={isGenerating}
                        className="group flex items-center gap-3 rounded-xl border border-stone-200/50 bg-white/60 backdrop-blur-sm px-5 py-3 text-sm shadow-[0_2px_8px_-4px_rgba(0,0,0,0.04)] transition-all duration-300 hover:bg-white/90 hover:border-stone-300/70 hover:shadow-[0_8px_28px_-10px_rgba(0,0,0,0.15)] active:scale-[0.97] disabled:opacity-50 hover:-translate-y-0.5"
                        style={{ animation: `recIn 0.6s cubic-bezier(0.21, 0.89, 0.32, 1) ${i * 0.08}s both` }}
                      >
                        <span className="text-lg">{rec.badge.match(/^\S+/)?.[0] || '🎯'}</span>
                        <div className="text-left min-w-0">
                          <p className="text-sm font-semibold text-stone-700 truncate">{rec.title}</p>
                          <p className="text-xs text-stone-400 truncate">{rec.badgeZh.replace(/^\S+\s*/, '')}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : null}
                </div>
              </div>

              {/* ---- Generation Overlay ---- */}
              {isGenerating && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/5 backdrop-blur-sm animate-fade-in">
                  <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-stone-200/60 px-10 py-8 text-center max-w-sm mx-4">
                    <div className="relative mx-auto mb-5 h-16 w-16">
                      <div className="absolute inset-0 rounded-full border-2 border-stone-200" />
                      <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-slate-900 animate-spin" style={{ animationDuration: '1s' }} />
                      <div className="absolute inset-2 rounded-full bg-stone-100 flex items-center justify-center text-xl">✨</div>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mb-2">Crafting Your Scenario</h3>
                    <p className="text-sm text-stone-500 leading-relaxed">DeepSeek is generating a custom immersive scenario based on your request...</p>
                    <div className="mt-5 flex justify-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-stone-300 animate-bounce" style={{ animationDelay: '0s' }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: '0.15s' }} />
                      <span className="h-1.5 w-1.5 rounded-full bg-stone-500 animate-bounce" style={{ animationDelay: '0.3s' }} />
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        ) : (
          /* -------- SESSION ACTIVE (70/30 layout) -------- */
          <>
            <div className="flex-1 flex min-h-0 px-6 md:px-10 pb-4">
              <div className="mx-auto max-w-6xl w-full flex gap-6 min-h-0">

                {/* ========== LEFT: Chat (70%) ========== */}
                <div className="flex-[6.5] flex flex-col min-w-0">
                  <div className="flex-1 overflow-y-auto space-y-4 pr-2 scrollbar-thin"
                    style={{
                      backgroundImage: 'radial-gradient(ellipse at 50% 0%, rgba(230,215,200,0.08), transparent 70%)',
                    }}
                  >
                    {messages.map((msg) => (
                      <div key={msg.id} className="animate-in">
                        {msg.role === 'ai' ? (
                          /* ---- AI Bubble: light left ---- */
                          <div className="flex items-start gap-3">
                            <img
                              src="/nailong/nailong.webp"
                              alt="Nai"
                              className="shrink-0 mt-1 w-9 h-9 rounded-full object-cover"
                              style={{ backgroundColor: '#F5F3F0' }}
                            />
                            <div className="max-w-prose">
                              <p className="text-lg leading-relaxed text-stone-800 rounded-2xl rounded-tl-sm px-5 py-3.5 shadow-xs"
                                style={{
                                  backgroundColor: '#F5F3F0',
                                  borderLeft: '3px solid rgba(0,0,0,0.06)',
                                }}>
                                {msg.text}
                              </p>
                              {msg.translation && translatedIds.has(msg.id) && (
                                <p className="text-sm text-stone-500 bg-stone-50/80 rounded-xl px-4 py-2 mt-1.5 ml-1">
                                  {msg.translation}
                                </p>
                              )}
                              {msg.translation && (
                                <button onClick={() => toggleTranslate(msg.id)}
                                  className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-600 transition-colors mt-1.5 ml-1"
                                >
                                  <TranslateIcon />
                                  <span>{translatedIds.has(msg.id) ? 'Hide' : 'Translate'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          /* ---- User Bubble: dark right ---- */
                          <div className="flex items-start justify-end gap-3">
                            <div className="max-w-prose">
                              <p className="text-base leading-relaxed text-white rounded-2xl rounded-tr-sm px-4 py-3 shadow-xs"
                                style={{ backgroundColor: '#2F2F2F' }}>
                                {msg.text}
                              </p>
                            </div>
                            <img
                              src="/nailong/OIP-C.webp"
                              alt="You"
                              className="shrink-0 mt-1 w-11 h-11 rounded-full object-cover"
                            />
                          </div>
                        )}
                      </div>
                    ))}
                    {isLoading && (
                      <div className="flex items-start gap-3 animate-in">
                        <img src="/nailong/nailong.webp" alt="Nai" className="shrink-0 mt-1 w-9 h-9 rounded-full object-cover"
                          style={{ backgroundColor: '#F5F3F0' }} />
                        <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm px-5 py-3.5"
                          style={{ backgroundColor: '#F5F3F0' }}>
                          <span className="h-2 w-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: '0s' }} />
                          <span className="h-2 w-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: '0.15s' }} />
                          <span className="h-2 w-2 rounded-full bg-stone-400 animate-bounce" style={{ animationDelay: '0.3s' }} />
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>
                </div>

                {/* ========== RIGHT: Panel (30%) ========== */}
                <div className="flex-[3.5] shrink-0 hidden md:flex flex-col gap-4">

                  {/* 🏆 Mission Goals — separate container */}
                  {scenario.goals && (
                    <div className="rounded-3xl border border-stone-200/60 bg-white/70 backdrop-blur-xl p-5 shadow-[0_2px_20px_-4px_rgba(0,0,0,0.06)]">
                      <div className="mb-3 pb-2 border-b border-stone-200/40">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-stone-400 flex items-center gap-1.5">
                          <span>🏆</span> Mission Goals
                        </p>
                      </div>
                      <div className="space-y-2">
                        {scenario.goals.map((goal, i) => (
                          <div key={i} className="flex items-start gap-2.5 text-sm text-stone-700">
                            <span className="shrink-0 mt-0.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold bg-stone-100 text-stone-500">
                              {i + 1}
                            </span>
                            <span>{showChinese ? goal.textZh : goal.text}{goalStatus(i)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Corrections & Hints — sticky panel */}
                  <div className="sticky top-0 rounded-3xl border border-stone-200/60 bg-white/70 backdrop-blur-xl p-5 shadow-[0_2px_20px_-4px_rgba(0,0,0,0.06)] max-h-full overflow-y-auto">

                    {/* 📝 CORRECTIONS & SUGGESTIONS */}
                    <details className="coach-panel-item mb-3">
                      <summary className="cursor-pointer mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-400">
                        {corrections ? 'Corrections & Suggestions' : 'Feedback'}
                      </summary>

                      {!corrections ? (
                        <div className="flex flex-col items-center justify-center py-6 text-center">
                          <div className="mb-2 rounded-full bg-stone-100 p-3">
                            <svg className="h-5 w-5 text-stone-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <p className="text-xs text-stone-400 leading-relaxed">{feedbackUnavailable ? 'No teaching notes returned.' : messages.length > 1 ? 'No verified edit to show.' : 'Start speaking to receive instant feedback.'}</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {/* Original → Optimized */}
                          {corrections.optimized && (
                            <div className="rounded-xl bg-stone-50/80 border border-stone-200/40 p-3">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 mb-1">You said</p>
                              <p className="text-sm text-stone-600 line-through decoration-rose-300/70 mb-2">{corrections.original}</p>
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 mb-1">Optimized</p>
                              <p className="text-sm font-medium text-stone-800">{corrections.optimized}</p>
                            </div>
                          )}

                          {/* Audit Details */}
                          {corrections.auditDetails.length > 0 && (
                            <div className="space-y-2">
                              {corrections.auditDetails.map((item, i) => (
                                <div key={i} className="rounded-xl bg-rose-50/60 border border-rose-200/40 p-3">
                                  <div className="flex items-center gap-1.5 mb-1">
                                    <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${item.type === 'Typo' ? 'bg-rose-200 text-rose-700' : 'bg-amber-200 text-amber-700'}`}>
                                      {item.type}
                                    </span>
                                  </div>
                                  <p className="text-xs">
                                    <span className="text-rose-500 line-through">{item.wrong}</span>
                                    <span className="text-stone-300 mx-1">→</span>
                                    <span className="text-emerald-600 font-medium">{item.correct}</span>
                                  </p>
                                  <p className="text-[11px] text-stone-500 mt-1">{item.why}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Native Upgrade */}
                          {corrections.nativeUpgrade && (
                            <div className="rounded-xl bg-indigo-50/60 border border-indigo-200/40 p-3">
                              <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 mb-1">Optional phrasing</p>
                              <p className="text-sm font-medium text-stone-800">{corrections.nativeUpgrade.expression}</p>
                              <p className="text-[11px] text-stone-500 mt-1">{corrections.nativeUpgrade.why}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </details>

                    {/* 💡 Hints */}
                    <div>
                      <button onClick={toggleHints} type="button"
                        className="inline-flex items-center gap-1.5 text-xs text-stone-400 hover:text-stone-600 transition-colors px-2 py-1 rounded-lg hover:bg-stone-100/60 cursor-pointer w-full">
                        <span>💡 Reply Hints</span>
                        <span className="text-stone-300">(不会接话？点我)</span>
                        <svg className={`h-3 w-3 ml-auto transition-transform ${showHints ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5" />
                        </svg>
                      </button>
                      {showHints && (
                        <div className="mt-2 rounded-2xl bg-white/80 border border-stone-200/50 shadow-sm p-3 animate-fade-in">
                          {nextHints.pillars.length > 0 && (
                            <div className="mb-3">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-stone-400 mb-2">Conversation Pillars</p>
                              <p className="text-[10px] text-stone-300 mb-1.5">(完整长句 · 可直接照读救场)</p>
                              <div className="space-y-1">
                                {nextHints.pillars.map((s, i) => (
                                  <div key={i} onClick={() => selectHint(s, true)}
                                    className="text-xs text-stone-700 bg-white border border-stone-200/60 rounded-lg px-3 py-2 hover:bg-amber-50/50 hover:border-amber-200/40 transition-colors cursor-pointer">
                                    💬 {s}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {nextHints.vocabulary.length > 0 && (
                            <div>
                              <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-stone-400 mb-2">Power Vocabulary</p>
                              <p className="text-[10px] text-stone-300 mb-1.5">(地道短语弹药库 · 自由组句)</p>
                              <div className="flex flex-wrap gap-1.5">
                                {nextHints.vocabulary.map((phrase, j) => (
                                  <span key={j} onClick={() => selectHint(phrase)}
                                    className="text-xs text-stone-700 bg-amber-50/60 border border-amber-200/30 rounded-lg px-3 py-1.5 hover:bg-amber-100/50 transition-colors inline-flex items-center gap-1 cursor-pointer">
                                    <span>⚡</span> {phrase}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {nextHints.pillars.length === 0 && nextHints.vocabulary.length === 0 && (
                            <p className="text-xs text-stone-600">No hints are available for this reply.</p>
                          )}
                        </div>
                      )}
                    </div>

                  </div>
                </div>
              </div>
            </div>

            {/* ========== Input Footer ========== */}
            <footer className="shrink-0 w-full px-6 pb-24 pt-2 md:px-10 lg:pb-6">
              <div className="mx-auto max-w-2xl">
                {agent && currentDecision?.card && dismissedTurn !== currentDecision.turn && !isLoading && !isSessionComplete && (
                  <aside className="mb-2 rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-sm text-teal-950">
                    <button type="button" onClick={() => setDismissedTurn(currentDecision.turn)} className="float-right text-xs underline">Hide note</button>
                    <strong>{currentDecision.action === 'background' ? 'Background' : currentDecision.action === 'frame' ? 'Sentence frame' : 'Key words'} · Goal {currentDecision.target}</strong>
                    <p>{currentDecision.card}</p>
                  </aside>
                )}
                {isSessionComplete && sessionCompleteReason && <p role="status">{sessionCompleteReason}</p>}
                {replyError && <p role="alert" className="mb-2 text-sm text-rose-700">{replyError}</p>}
                {voiceError && <p role="alert" className="mb-2 text-sm text-rose-700">{voiceError}</p>}
                {isFinalizingVoice && <p role="status" className="mb-2 text-sm text-stone-600">Finishing transcription…</p>}
                {feedbackUnavailable && !isSessionComplete && <p role="status" className="mb-2 text-sm text-stone-600">Feedback unavailable for this turn. You can keep talking.</p>}
                {/* View Results button — right aligned */}
                {isSessionComplete && !showOverlay && (
                  <div className="mb-3 flex justify-end">
                    <button onClick={() => setShowOverlay(true)}
                      className="inline-flex items-center gap-2 bg-slate-900 text-white rounded-xl px-5 py-2.5 text-sm font-bold tracking-wide transition-all duration-300 hover:bg-slate-800 hover:scale-105 hover:shadow-[0_8px_24px_-8px_rgba(30,30,50,0.3)] active:scale-[0.95] shadow-lg animate-pulse">
                      View Results → 查看结算
                    </button>
                  </div>
                )}

                {/* Finish suggestion — user can keep chatting or end */}
                {(showFinishSuggestion || summaryId || story) && !lost && !isSessionComplete && (
                  <div className="mb-3 flex items-center justify-between rounded-xl px-4 py-2.5"
                    style={{ backgroundColor: '#F8F6F4' }}>
                    <p className="text-xs" style={{ color: '#888888' }}>
                      {!showFinishSuggestion ? '' : currentDecision?.action === 'choice' ? 'Keep talking, open hints if available, or end here.' : 'You can wrap up now or keep chatting'}
                    </p>
                    <button onClick={() => {
                      endVoiceInput()
                      if (!demoMode && summaryId) {
                        const ensureFinished = finishPractice(sessionId.current, issues)
                        setReady(() => ensureFinished)
                        sessionId.current = ''
                      } else releasePractice()
                      setMetrics(summarizePractice(opportunities.current.values()))
                      setIsSessionComplete(true)
                    }} disabled={isLoading || isListening || isFinalizingVoice}
                      className="rounded-lg px-3 py-1.5 text-xs font-medium text-white transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95"
                      style={{ backgroundColor: '#262626' }}>
                      End Session
                    </button>
                  </div>
                )}
                <form onSubmit={handleSubmit} className="relative flex items-center gap-2">
                  {/* Emoji Picker */}
                  {showEmojiPicker && (
                    <div className="absolute bottom-full left-0 mb-2 z-10 rounded-2xl border bg-white/95 backdrop-blur-xl p-3 shadow-xl"
                      style={{ borderColor: 'rgba(0,0,0,0.06)', maxWidth: '320px' }}>
                      <div className="flex flex-wrap gap-1">
                        {['😊','😂','🥹','😅','🤣','😏','😤','😡','😢','😭','🤔','😳','🙄','😴','🥱','😎','🤩','🥳','😰','😱','🤗','😈','🤡','💀','👍','👎','👊','✌️','🤝','🫶','💪','🙏','🎉','🔥','✨','💯','❤️','💔','👏','🙌','😆','😋','🤭','😌','😇','🥺','😒','😜','🤪','😝','🤑','🤠','😺','🙈','💩','⭐','🌈','🎯','🎊','🎁','🎈','🚀','💡','📌','💎','🃏','♠️','♥️','♣️','♦️','🔄','✔️','❌','⭕','🛑','💬','🗣️','👀','🫣'].map((emoji) => (
                          <button key={emoji} type="button" onClick={() => { setInputText((t) => t + emoji); inputRef.current?.focus() }}
                            className="h-8 w-8 flex items-center justify-center rounded-lg text-lg hover:bg-stone-100 transition-colors">
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="relative flex-1 flex items-center bg-white/90 backdrop-blur-sm rounded-2xl shadow-lg border border-slate-200 shadow-slate-900/5 transition-all duration-300 hover:bg-white hover:border-stone-300/60 hover:shadow-[0_8px_32px_-10px_rgba(0,0,0,0.18)] focus-within:bg-white focus-within:border-stone-300/70 focus-within:shadow-[0_4px_24px_-8px_rgba(0,0,0,0.18)]">
                    <button type="button" onClick={toggleListening} disabled={!!lost || isLoading || isSessionComplete || isFinalizingVoice}
                      className={`shrink-0 ml-3 p-2 rounded-xl transition-all duration-200 ${isListening ? 'bg-rose-100 text-rose-600 animate-pulse shadow-sm' : 'text-stone-400 hover:text-stone-600 hover:bg-stone-100/60'}`}
                      aria-label={isListening ? 'Stop recording and send' : 'Start voice input'}
                      title={isListening ? 'Stop recording and send' : 'Start voice input'}>
                      <MicIcon active={isListening} />
                    </button>
                    <button type="button" onClick={() => setShowEmojiPicker((v) => !v)} disabled={!!lost || isLoading || isListening || isSessionComplete}
                      className="shrink-0 p-2 rounded-xl text-stone-400 hover:text-stone-600 hover:bg-stone-100/60 transition-all"
                      title="Emoji">
                      <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.182 15.182a4.5 4.5 0 01-6.364 0M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75c0 .414-.168.75-.375.75S9 10.164 9 9.75 9.168 9 9.375 9s.375.336.375.75zm-.375 0h.008v.015h-.008V9.75zm5.625 0c0 .414-.168.75-.375.75s-.375-.336-.375-.75.168-.75.375-.75.375.336.375.75zm-.375 0h.008v.015h-.008V9.75z" />
                      </svg>
                    </button>
                    <input ref={inputRef} type="text" value={inputText}
                      onChange={(e) => setInputText(e.target.value)} onKeyDown={handleKeyDown}
                      placeholder={isListening ? 'Listening...' : 'Type a message or click mic to speak...'}
                      className="flex-1 bg-transparent px-3 py-3.5 text-sm text-stone-800 placeholder:text-stone-400 outline-none min-w-0"
                      disabled={!!lost || isLoading || isListening || isSessionComplete} />
                    <button type="submit" aria-label="Send message" disabled={!inputText.trim() || isLoading || isListening || isSessionComplete}
                      className={`shrink-0 mr-2 rounded-xl p-2.5 transition-all duration-200 ${inputText.trim() && !isListening ? 'bg-slate-900 text-white hover:bg-slate-800 hover:scale-110 active:scale-95 shadow-sm' : 'bg-stone-100 text-stone-300'}`}>
                      <SendIcon />
                    </button>
                  </div>
                </form>
              </div>
            </footer>

            {/* ———— Scenario Clear Overlay ———— */}
            {showOverlay && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/10 backdrop-blur-[2px] animate-fade-in">
                <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl border border-stone-200/60 p-8 max-w-md max-h-[90vh] overflow-y-auto w-full mx-4 text-center animate-in">
                  <div className="text-4xl mb-3">🎬</div>
                  <h2 className="text-2xl font-black text-slate-900">Practice ended</h2>

                  <div className="mb-4 space-y-1 text-left text-xs text-stone-600">
                    <p>Hint access {formatPracticeRate(metrics.opened, metrics.available)}</p>
                    <p>Hint selection {formatPracticeRate(metrics.selected, metrics.available)}</p>
                    <p>Hint coverage {formatPracticeRate(metrics.available, metrics.total)}</p>
                    <p>Automatic hints {metrics.autoShown}. Unavailable {metrics.unavailable.opening} opening, {metrics.unavailable['compact-screen']} compact screen, {metrics.unavailable['feedback-unavailable']} feedback failure, {metrics.unavailable.empty} empty.</p>
                    <p>Access and selection use the opportunities with hints. Coverage uses all answered opportunities. Screen size and sample size affect these rates.</p>
                  </div>
                  <section aria-label="Practice evidence" className="mb-4 rounded-xl bg-slate-50 p-3 text-left text-xs text-slate-700">
                    {story && <p className="mb-2">Fictional scenario · {story.result === 'achieved' ? 'practice goals met' : story.result}
                      {story.evidence && <> · “{story.evidence}”</>} · Estimated from this dialogue, independent of English quality.</p>}
                    <h3 className="text-sm font-semibold">Rule-based estimate · {outcomes[assessment.outcome]}</h3>
                    <p className="mt-1">{assessment.count} answered turns · Highest hint use: {metrics.fullSentences ? 'Selected wording (full sentence)' : metrics.selected ? 'Selected wording (phrase)' : metrics.opened ? 'Viewed hints' : metrics.available ? 'No hints opened' : 'No accessible hints'}</p>
                    <p>Only your replies count. Rules may miss other wording. Hint use does not determine proficiency.</p>
                    {agent && decisions.length > 0 && (
                      <details className="mt-2">
                        <summary className="cursor-pointer font-semibold">Coaching history</summary>
                        {decisions.map((step, i) => (
                          <p key={step.turn}>Turn {step.turn} · {step.action} {step.target > 0 && step.action !== 'continue' ? '· Goal ' + step.target : ''}
                            {step.askedGoal && ' · Prompted for goal ' + step.askedGoal + ' → ' + (decisions[i + 1]?.answerToQuestion ?? 'not observed')}
                            {step.action === 'followup' && ' → ' + (decisions[i + 1]?.askedGoal ? 'applied' : decisions[i + 1]?.outcome ?? 'not observed')}
                            {['phrase', 'frame', 'background'].includes(step.action) && ' → ' + (decisions[i + 1]?.outcome ?? 'not observed')}
                          </p>
                        ))}
                      </details>
                    )}
                    {issues.length > 0 && <p className="mt-2">During practice · {issues.join(' · ')}</p>}
                    {interrupted && <p>Interrupted practice. Review individual turns below.</p>}
                    {conflict && <p role="status" className="mt-2 font-semibold text-amber-800">Review needed · Your assessment differs from the estimate. Both are shown.</p>}
                  </section>
                  <label className="mb-4 block text-left text-sm">
                    Task outcome (self-assessed)
                    <span className="mt-1 block text-xs text-stone-600">Use your conversation as evidence. Choose achieved for all goals, partial for some, or not achieved for none. Choose unable to assess if the evidence is missing.</span>
                    <select value={taskResult} onChange={event => setTaskResult(event.target.value)} className="mt-1 block w-full rounded-lg border p-2">
                      <option value="not-assessed">Unable to assess</option>
                      <option value="achieved">Achieved</option>
                      <option value="partial">Partially achieved</option>
                      <option value="unachieved">Not achieved</option>
                    </select>
                  </label>
                  {scenario.rubric && (
                    <p className="mb-3 text-left text-xs text-stone-600">
                      Preset difficulty: {scenario.rubric.difficulty} ({scenario.rubric.version}) · {scenario.rubric.factors.join(', ')}
                    </p>
                  )}
                  <details className="mb-4 text-left text-xs text-stone-700">
                    <summary className="cursor-pointer font-semibold">Practice context · optional</summary>
                    {([
                      ['background', 'Topic knowledge', ['New to this topic', 'Some background', 'Experienced']],
                      ['familiarity', 'Scenario familiarity', ['First encounter', 'Practiced before', 'Very familiar']],
                      ['obstacle', 'Main difficulty', ['Finding the words', 'Topic knowledge', 'Both', 'Technical interruption', 'None']],
                    ] as const).map(([key, label, options]) => (
                      <label key={key} className="mt-3 block">{label}
                        <select value={context[key]} onChange={event => setContext({ ...context, [key]: event.target.value })}
                          className="mt-1 block w-full rounded-lg border p-2">
                          <option value="">Unspecified</option>
                          {options.map(option => <option key={option}>{option}</option>)}
                        </select>
                      </label>
                    ))}
                  </details>
                  {ready && summaryId && !demoMode && !interrupted && (
                    <SavePractice id={summaryId} ready={ready} review={{ ...context, self: taskResult as Review['self'] }} />
                  )}
                  {/* Mission Goals Summary */}
                  {scenario.goals && (
                    <div className="bg-emerald-50/60 rounded-2xl border border-emerald-200/30 p-4 mb-4 text-left">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-400 mb-2">🏆 Mission Goals</p>
                      {scenario.goals.map((goal, i) => (
                        <div key={i} className="mb-2 text-xs text-stone-600 last:mb-0">
                          <p className="font-medium">{goal.text}{goalStatus(i)}</p>
                          {goal.evidence && <p className="mt-1 text-stone-500">Criterion · {goal.evidence}</p>}
                          {assessment.evidence[i] ? (
                            <blockquote className="my-2 break-words border-l-2 border-emerald-500 pl-2 text-slate-900">
                              Turn {assessment.evidence[i].turn} · “{assessment.evidence[i].quote}”
                            </blockquote>
                          ) : <p className="mt-1 italic">{scenario.rubric ? 'No matching reply found' : 'Self-review only'}</p>}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Latest reply · suggested corrections */}
                  {corrections && corrections.auditDetails.length > 0 && (
                    <div className="bg-amber-50/60 rounded-2xl border border-amber-200/30 p-4 mb-6 text-left">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-stone-400 mb-3">Latest reply · suggested corrections</p>
                      {corrections.auditDetails.map((item, i) => (
                        <div key={i} className="mb-2 last:mb-0 text-xs">
                          <span className="text-rose-500 line-through">{item.wrong}</span>
                          <span className="text-stone-300 mx-1">→</span>
                          <span className="text-emerald-600 font-medium">{item.correct}</span>
                          <span className="text-stone-400 ml-1">({item.why})</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    <button onClick={resetPractice}
                      className="w-full bg-slate-900 text-white rounded-xl px-5 py-3 font-bold tracking-wide hover:bg-slate-800 transition-all active:scale-[0.97]">
                      Practice This Scenario Again
                    </button>
                    <button onClick={() => {
                      resetPractice()
                      const demoIds = [...DEMO_SCENARIO_IDS.values()]
                      const candidates = SEED_SCENARIOS.filter(seed => seed.id !== scenario.id && (!demoMode || demoIds.includes(seed.id)))
                      setScenario(candidates[Math.floor(Math.random() * candidates.length)])
                    }}
                      className="w-full bg-stone-100 text-stone-600 rounded-xl px-5 py-3 font-medium hover:bg-stone-200 transition-all active:scale-[0.97]">
                      Shuffle to Next → 换一个 🎲
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        .animate-in { animation: fadeUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
        .animate-hero { animation: heroIn 0.6s cubic-bezier(0.16, 1, 0.3, 1) both; }
        @keyframes heroIn { from { opacity: 0; transform: translateY(16px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes recIn { 0% { opacity: 0; transform: translateY(16px) scale(0.95); } 60% { opacity: 1; transform: translateY(-2px) scale(1.01); } 100% { opacity: 1; transform: translateY(0) scale(1); } }
        .animate-fade-in { animation: fadeIn 0.3s ease-out both; }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
        .scrollbar-thin::-webkit-scrollbar { width: 4px; }
        .scrollbar-thin::-webkit-scrollbar-track { background: transparent; }
        .scrollbar-thin::-webkit-scrollbar-thumb { background: rgba(0,0,0,0.08); border-radius: 99px; }
      `}</style>
    </div>
  )
}
