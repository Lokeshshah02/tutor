import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import './App.css'

const stages = [
  { id: 'rephrase', label: 'Understand the problem', number: '01' },
  { id: 'test-cases', label: 'Explore test cases', number: '02' },
  { id: 'hand-trace', label: 'Trace it by hand', number: '03' },
  { id: 'brute-force', label: 'Try a first approach', number: '04' },
  { id: 'optimize', label: 'Find a better way', number: '05' },
  { id: 'pseudocode', label: 'Write your plan', number: '06' },
  { id: 'code', label: 'Write the code', number: '07' },
  { id: 'reveal', label: 'Reveal the pattern', number: '08' },
] as const

const languages = ['Python', 'Java', 'Go', 'JavaScript', 'TypeScript', 'C++'] as const

type StageId = (typeof stages)[number]['id']
type Language = (typeof languages)[number]
type TutorDrag = { pointerId: number; startX: number; startY: number; left: number; top: number }
type ResizeEdge = 'n' | 'e' | 's' | 'w' | 'ne' | 'se' | 'sw' | 'nw'
type TextSizeScope = 'overall' | 'tutor' | 'other'
type TextScaleVariables = CSSProperties & {
  '--overall-text-scale': number
  '--tutor-text-scale': number
  '--other-text-scale': number
}
type TutorResize = {
  pointerId: number
  edge: ResizeEdge
  startX: number
  startY: number
  left: number
  top: number
  width: number
  height: number
}

const resizeHandles: { edge: ResizeEdge; label: string }[] = [
  { edge: 'n', label: 'top' },
  { edge: 'e', label: 'right' },
  { edge: 's', label: 'bottom' },
  { edge: 'w', label: 'left' },
  { edge: 'ne', label: 'top-right corner' },
  { edge: 'se', label: 'bottom-right corner' },
  { edge: 'sw', label: 'bottom-left corner' },
  { edge: 'nw', label: 'top-left corner' },
]

type Message = { role: 'tutor' | 'you'; text: string }

function apiErrorMessage(payload: unknown, fallback: string) {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    typeof payload.error === 'string'
  ) {
    return payload.error
  }
  return fallback
}

async function readApiPayload(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? ''
  if (!contentType.includes('application/json')) {
    throw new Error(
      'The API endpoint returned an unexpected non-JSON response. Make sure the backend or Netlify Functions are deployed and handling /api routes.',
    )
  }
  return response.json()
}

function App() {
  const tutorPanelRef = useRef<HTMLElement | null>(null)
  const tutorDragRef = useRef<TutorDrag | null>(null)
  const tutorResizeRef = useRef<TutorResize | null>(null)
  const [activeStage, setActiveStage] = useState<StageId>('rephrase')
  const [visitedStages, setVisitedStages] = useState<StageId[]>(['rephrase'])
  const [problem, setProblem] = useState('')
  const [rephraseNotes, setRephraseNotes] = useState('')
  const [caseNotes, setCaseNotes] = useState('')
  const [traceNotes, setTraceNotes] = useState('')
  const [approach, setApproach] = useState('')
  const [optimizeNotes, setOptimizeNotes] = useState('')
  const [plan, setPlan] = useState('')
  const [planReady, setPlanReady] = useState(false)
  const [codeNotes, setCodeNotes] = useState('')
  const [language, setLanguage] = useState<Language>('Python')
  const [revealed, setRevealed] = useState(false)
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'tutor',
      text: 'Paste any problem to work through it step by step, or ask a general question. When a problem is loaded, pattern names and full solution code stay withheld until you unlock reveal.',
    },
  ])
  const [draft, setDraft] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [keyDraft, setKeyDraft] = useState('')
  const [keyDialogOpen, setKeyDialogOpen] = useState(true)
  const [showApiKey, setShowApiKey] = useState(false)
  const [keyError, setKeyError] = useState('')
  const [isConnecting, setIsConnecting] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const [panelPosition, setPanelPosition] = useState<{ left: number; top: number } | null>(null)
  const [panelSize, setPanelSize] = useState<{ width: number; height: number } | null>(null)
  const [isTutorMinimized, setIsTutorMinimized] = useState(false)
  const [isTutorExpanded, setIsTutorExpanded] = useState(false)
  const [panelResetKey, setPanelResetKey] = useState(0)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() =>
    window.matchMedia('(max-width: 900px)').matches,
  )
  const [textSizeScope, setTextSizeScope] = useState<TextSizeScope>('overall')
  const [textScales, setTextScales] = useState<Record<TextSizeScope, number>>({
    overall: 1,
    tutor: 1.2,
    other: 1,
  })

  const currentTextScale = textScales[textSizeScope]
  const textScaleStyle: TextScaleVariables = {
    '--overall-text-scale': textScales.overall,
    '--tutor-text-scale': textScales.tutor,
    '--other-text-scale': textScales.other,
  }
  const activeStageLabel =
    stages.find((stage) => stage.id === activeStage)?.label ?? 'Learning session'
  const panelPositionStyle =
    panelPosition && !isTutorExpanded
      ? {
          left: `${panelPosition.left}px`,
          top: `${panelPosition.top}px`,
          right: 'auto',
          bottom: 'auto',
        }
      : undefined
  const panelStyle = {
    ...(panelPositionStyle ?? {}),
    ...(panelSize && !isTutorExpanded
      ? { width: `${panelSize.width}px`, height: `${panelSize.height}px` }
      : {}),
  }

  useEffect(() => {
    function keepPanelInViewport() {
      setPanelPosition((current) => {
        const bounds = tutorPanelRef.current?.getBoundingClientRect()
        if (!current || !bounds) return current
        const maxLeft = Math.max(16, window.innerWidth - bounds.width - 16)
        const maxTop = Math.max(16, window.innerHeight - bounds.height - 16)
        const left = Math.max(16, Math.min(bounds.left, maxLeft))
        const top = Math.max(16, Math.min(bounds.top, maxTop))
        return left === current.left && top === current.top ? current : { left, top }
      })
    }

    window.addEventListener('resize', keepPanelInViewport)
    return () => window.removeEventListener('resize', keepPanelInViewport)
  }, [])

  useEffect(() => {
    const compactSidebar = window.matchMedia('(max-width: 900px)')
    function updateSidebar(event: MediaQueryListEvent) {
      setIsSidebarCollapsed(event.matches)
    }

    compactSidebar.addEventListener('change', updateSidebar)
    return () => compactSidebar.removeEventListener('change', updateSidebar)
  }, [])

  function adjustTextSize(amount: number) {
    setTextScales((current) => ({
      ...current,
      [textSizeScope]: Math.max(
        0.8,
        Math.min(1.6, Math.round((current[textSizeScope] + amount) * 10) / 10),
      ),
    }))
  }

  function goToStage(stage: StageId) {
    setActiveStage(stage)
    setVisitedStages((current) => (current.includes(stage) ? current : [...current, stage]))
  }

  function revealPattern() {
    setRevealed(true)
    goToStage('reveal')
  }

  function activeStageNotes() {
    switch (activeStage) {
      case 'rephrase':
        return rephraseNotes
      case 'test-cases':
        return caseNotes
      case 'hand-trace':
        return traceNotes
      case 'optimize':
        return optimizeNotes
      case 'code':
        return codeNotes
      default:
        return ''
    }
  }

  function startTutorDrag(event: PointerEvent<HTMLDivElement>) {
    if (
      isTutorExpanded ||
      event.button !== 0 ||
      (event.target instanceof HTMLElement && event.target.closest('button'))
    ) {
      return
    }
    const bounds = tutorPanelRef.current?.getBoundingClientRect()
    if (!bounds) return

    tutorDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveTutorPanel(event: PointerEvent<HTMLDivElement>) {
    const drag = tutorDragRef.current
    const panel = tutorPanelRef.current
    if (!drag || drag.pointerId !== event.pointerId || !panel) return

    const bounds = panel.getBoundingClientRect()
    const minLeft = window.innerWidth <= 900 ? 62 : 16
    const maxLeft = Math.max(minLeft, window.innerWidth - bounds.width - 16)
    const maxTop = Math.max(16, window.innerHeight - bounds.height - 16)
    setPanelPosition({
      left: Math.max(minLeft, Math.min(drag.left + event.clientX - drag.startX, maxLeft)),
      top: Math.max(16, Math.min(drag.top + event.clientY - drag.startY, maxTop)),
    })
  }

  function stopTutorDrag(event: PointerEvent<HTMLDivElement>) {
    if (tutorDragRef.current?.pointerId !== event.pointerId) return
    tutorDragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function resizeTutorFromEdge(edge: ResizeEdge, deltaX: number, deltaY: number, bounds: DOMRect) {
    const minWidth = Math.min(320, window.innerWidth - 32)
    const minHeight = Math.min(380, window.innerHeight - 32)
    let { left, top, width, height } = bounds

    if (edge.includes('w')) {
      const fixedRight = bounds.right
      width = Math.max(minWidth, Math.min(bounds.width - deltaX, fixedRight - 16))
      left = fixedRight - width
    } else if (edge.includes('e')) {
      width = Math.max(minWidth, Math.min(bounds.width + deltaX, window.innerWidth - left - 16))
    }

    if (edge.includes('n')) {
      const fixedBottom = bounds.bottom
      height = Math.max(minHeight, Math.min(bounds.height - deltaY, fixedBottom - 16))
      top = fixedBottom - height
    } else if (edge.includes('s')) {
      height = Math.max(minHeight, Math.min(bounds.height + deltaY, window.innerHeight - top - 16))
    }

    return { left, top, width, height }
  }

  function startTutorResize(edge: ResizeEdge, event: PointerEvent<HTMLButtonElement>) {
    if (isTutorExpanded || event.button !== 0) return
    const bounds = tutorPanelRef.current?.getBoundingClientRect()
    if (!bounds) return

    event.preventDefault()
    event.stopPropagation()
    tutorResizeRef.current = {
      pointerId: event.pointerId,
      edge,
      startX: event.clientX,
      startY: event.clientY,
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function moveTutorResize(event: PointerEvent<HTMLButtonElement>) {
    const resize = tutorResizeRef.current
    if (!resize || resize.pointerId !== event.pointerId) return

    const bounds = new DOMRect(resize.left, resize.top, resize.width, resize.height)
    const size = resizeTutorFromEdge(
      resize.edge,
      event.clientX - resize.startX,
      event.clientY - resize.startY,
      bounds,
    )
    setPanelPosition({ left: size.left, top: size.top })
    setPanelSize({ width: size.width, height: size.height })
  }

  function stopTutorResize(event: PointerEvent<HTMLButtonElement>) {
    if (tutorResizeRef.current?.pointerId !== event.pointerId) return
    tutorResizeRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  function resizeTutorWithKeyboard(edge: ResizeEdge, event: KeyboardEvent<HTMLButtonElement>) {
    const delta = 16
    const deltaX = edge.includes('e')
      ? event.key === 'ArrowRight'
        ? delta
        : event.key === 'ArrowLeft'
          ? -delta
          : 0
      : edge.includes('w')
        ? event.key === 'ArrowRight'
          ? -delta
          : event.key === 'ArrowLeft'
            ? delta
            : 0
        : 0
    const deltaY = edge.includes('s')
      ? event.key === 'ArrowDown'
        ? delta
        : event.key === 'ArrowUp'
          ? -delta
          : 0
      : edge.includes('n')
        ? event.key === 'ArrowDown'
          ? -delta
          : event.key === 'ArrowUp'
            ? delta
            : 0
        : 0
    if (deltaX === 0 && deltaY === 0) return

    event.preventDefault()
    const bounds = tutorPanelRef.current?.getBoundingClientRect()
    if (!bounds) return
    const size = resizeTutorFromEdge(edge, deltaX, deltaY, bounds)
    setPanelPosition({ left: size.left, top: size.top })
    setPanelSize({ width: size.width, height: size.height })
  }

  function resetTutorPanel() {
    setPanelPosition(null)
    setPanelSize(null)
    setIsTutorExpanded(false)
    setPanelResetKey((current) => current + 1)
  }

  async function connectApiKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const key = keyDraft.trim()
    if (!key || isConnecting) return

    setKeyError('')
    setIsConnecting(true)
    try {
      const response = await fetch('/api/validate-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: key }),
        signal: AbortSignal.timeout(15_000),
      })
      const payload = await readApiPayload(response)
      if (!response.ok) {
        throw new Error(apiErrorMessage(payload, 'Gemini could not validate this key.'))
      }

      setApiKey(key)
      setKeyDraft('')
      setKeyDialogOpen(false)
    } catch (error) {
      setKeyError(
        error instanceof Error && error.name === 'TimeoutError'
          ? 'Gemini took too long to validate the key. Please try again.'
          : error instanceof Error
            ? error.message
            : 'Could not connect to Gemini. Check your connection and try again.',
      )
    } finally {
      setIsConnecting(false)
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = draft.trim()
    if (!text || !apiKey || isSending) return

    const userMessage: Message = { role: 'you', text }
    setMessages((current) => [...current, userMessage])
    setDraft('')
    setChatError('')

    if (text.toLowerCase() === 'reveal') {
      revealPattern()
      setMessages((current) => [
        ...current,
        {
          role: 'tutor',
          text: 'Pattern reveal is now unlocked. Ask the tutor to name the underlying pattern and connect it to your reasoning.',
        },
      ])
      return
    }

    setIsSending(true)
    try {
      const history = messages.slice(1).slice(-16).map((message) => ({
        role: message.role === 'you' ? 'user' : 'model',
        text: message.text,
      }))
      const context = {
        stage: activeStage,
        stageLabel: activeStageLabel,
        revealUnlocked: revealed,
        planReady,
        language,
        problem: problem.trim(),
        notes: activeStageNotes().trim(),
        initialApproach: approach.trim(),
        pseudocode: plan.trim(),
      }
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey,
          context,
          history,
          userMessage: text,
        }),
        signal: AbortSignal.timeout(45_000),
      })
      const payload = await readApiPayload(response)
      if (!response.ok) {
        throw new Error(apiErrorMessage(payload, 'Gemini could not answer. Please try again.'))
      }
      const reply =
        typeof payload !== 'object' ||
        payload === null ||
        !('reply' in payload)
          ? null
          : payload.reply
      if (typeof reply !== 'string' || !reply.trim()) {
        throw new Error('Gemini returned an invalid response. Please try again.')
      }
      setMessages((current) => [...current, { role: 'tutor', text: reply }])
    } catch (error) {
      setChatError(
        error instanceof Error
          ? error.message
          : 'Could not get a response from Gemini. Check your connection and try again.',
      )
    } finally {
      setIsSending(false)
    }
  }

  function askTutor(promptText: string) {
    setDraft(promptText)
    setIsTutorMinimized(false)
  }

  function openKeyDialog() {
    setKeyDraft('')
    setKeyError('')
    setShowApiKey(false)
    setKeyDialogOpen(true)
  }

  function renderStage() {
    switch (activeStage) {
      case 'rephrase':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">01 · PLAIN-LANGUAGE REPHRASE</span>
              <h2>Put the problem in your own words</h2>
              <p>Clarify the inputs, outputs, and constraints before thinking about a solution.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="rephrase-notes">Your plain-language summary</label>
              <textarea
                id="rephrase-notes"
                value={rephraseNotes}
                onChange={(event) => setRephraseNotes(event.target.value)}
                placeholder="What are you given, and what are you asked to find?"
                rows={5}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => goToStage('test-cases')}
                >
                  Next: Explore test cases <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor('Help me clarify this problem in plain language without suggesting an approach.')}
                >
                  Ask tutor to clarify
                </button>
              </div>
            </div>
          </>
        )
      case 'test-cases':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">02 · SMALL &amp; EDGE TEST CASES</span>
              <h2>Sketch a few cases to verify the rules</h2>
              <p>Include a tiny happy path, an empty or missing input, and a tricky edge case.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="case-notes">Test cases &amp; expected outputs</label>
              <textarea
                id="case-notes"
                value={caseNotes}
                onChange={(event) => setCaseNotes(event.target.value)}
                placeholder={'1. Small normal case:\n2. Empty / missing case:\n3. Edge case:'}
                rows={6}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => goToStage('hand-trace')}
                >
                  Next: Trace it by hand <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor('Suggest 3 small test cases (happy path, missing input, edge case) without solving them or naming an algorithm.')}
                >
                  Ask tutor for cases
                </button>
              </div>
            </div>
          </>
        )
      case 'hand-trace':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">03 · MANUAL HAND TRACE</span>
              <h2>Walk through one case step by step</h2>
              <p>Track what changes at each step before picking data structures or code.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="trace-notes">Trace scratchpad</label>
              <textarea
                id="trace-notes"
                value={traceNotes}
                onChange={(event) => setTraceNotes(event.target.value)}
                placeholder="Write down the state after each step of your example..."
                rows={6}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => goToStage('brute-force')}
                >
                  Next: Try a first approach <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor('Check my hand trace for the current example without jumping ahead to an optimization.')}
                >
                  Check my trace
                </button>
              </div>
            </div>
          </>
        )
      case 'brute-force':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">04 · FIRST APPROACH</span>
              <h2>Start with your own straightforward idea</h2>
              <p>Write down the simplest working approach first. You can optimize afterward.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="approach">Describe your first approach</label>
              <textarea
                id="approach"
                value={approach}
                onChange={(event) => setApproach(event.target.value)}
                placeholder="What would you check first? What gets repeated?"
                rows={5}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => goToStage('optimize')}
                >
                  Next: Find a better way <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor('Critique my first approach for correctness and repeated work, and ask one guiding question.')}
                >
                  Ask for a gentle critique
                </button>
              </div>
            </div>
          </>
        )
      case 'optimize':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">05 · OPTIMIZATION NOTES</span>
              <h2>Spot wasted work and bottlenecks</h2>
              <p>Look for repeated scans, redundant work, or state you can track directly.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="optimize-notes">Optimization ideas</label>
              <textarea
                id="optimize-notes"
                value={optimizeNotes}
                onChange={(event) => setOptimizeNotes(event.target.value)}
                placeholder="Which step is slow or repeated, and what could help you avoid it?"
                rows={5}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => goToStage('pseudocode')}
                >
                  Next: Write your plan <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor('Give me the smallest useful hint to optimize my current approach without full pseudocode or pattern names.')}
                >
                  Give me a small nudge
                </button>
              </div>
            </div>
          </>
        )
      case 'pseudocode':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">06 · PLAN BEFORE CODE</span>
              <h2>Explain your steps, not your syntax</h2>
              <p>Draft a language-independent plan and ask the tutor to critique it without rewriting it.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="plan">Your pseudocode plan</label>
              <textarea
                id="plan"
                value={plan}
                onChange={(event) => setPlan(event.target.value)}
                placeholder="Outline each step in plain English..."
                rows={8}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => {
                    setPlanReady(true)
                    goToStage('code')
                  }}
                >
                  Mark plan ready &amp; continue <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor('Critique my pseudocode plan for edge cases and bottlenecks without rewriting it.')}
                >
                  Ask tutor to critique
                </button>
              </div>
            </div>
          </>
        )
      case 'code':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">07 · YOUR PLAN, IN CODE</span>
              <h2>Translate your plan into code</h2>
              <p>Pick a language and draft your implementation or ask the tutor for targeted feedback.</p>
            </div>
            <div className="code-controls">
              <div className="language-tabs" role="group" aria-label="Programming language">
                {languages.map((item) => (
                  <button
                    className={language === item ? 'language-tab active' : 'language-tab'}
                    key={item}
                    type="button"
                    onClick={() => setLanguage(item)}
                    aria-pressed={language === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
            <div className="writing-form">
              <label htmlFor="code-notes">Code draft ({language})</label>
              <textarea
                id="code-notes"
                value={codeNotes}
                onChange={(event) => setCodeNotes(event.target.value)}
                placeholder={`Paste or draft your ${language} solution here...`}
                rows={9}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  onClick={revealPattern}
                >
                  Reveal the pattern <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => askTutor(`Help me review or turn my plan into ${language} code.`)}
                >
                  Ask tutor about {language}
                </button>
              </div>
            </div>
          </>
        )
      case 'reveal':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">08 · CONNECT THE DOTS</span>
              <h2>Pattern reveal</h2>
              <p>
                {revealed
                  ? 'Reveal is unlocked. The tutor can now name the formal pattern and give real-world examples.'
                  : 'Pattern names stay withheld until you explicitly unlock reveal.'}
              </p>
            </div>
            {revealed ? (
              <div className="pattern-card">
                <span className="feedback-label">Reveal unlocked</span>
                <p>
                  Ask your tutor to explain the formal pattern behind your problem,
                  connect it to the reasoning you used, and share practical engineering examples.
                </p>
                <div className="stage-actions">
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => askTutor('Now that reveal is unlocked, name the formal pattern behind my problem, connect it to my reasoning, and share practical software examples.')}
                  >
                    Ask tutor to explain the pattern <span aria-hidden="true">→</span>
                  </button>
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => setRevealed(false)}
                  >
                    Lock reveal again
                  </button>
                </div>
              </div>
            ) : (
              <div className="locked-card">
                <p>Ready to see the underlying pattern name and real-world applications?</p>
                <button
                  className="button button-primary"
                  type="button"
                  onClick={() => setRevealed(true)}
                >
                  Unlock pattern reveal <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </>
        )
    }
  }

  return (
    <>
      <div className="app-shell" style={textScaleStyle} inert={keyDialogOpen}>
        <aside id="learning-sidebar" className={`sidebar${isSidebarCollapsed ? ' collapsed' : ''}`}>
          <a className="brand" href="#" aria-label="Stepwise home">
            <span className="brand-mark" aria-hidden="true">s</span>
            <span>stepwise<span className="brand-dot">.</span></span>
          </a>
          <div className="sidebar-section-label">YOUR LEARNING PATH</div>
          <nav className="stage-nav" aria-label="Learning stages">
            {stages.map((item) => {
              const isCurrent = activeStage === item.id
              const isVisited = visitedStages.includes(item.id)
              return (
                <button
                  className={`stage-link${isCurrent ? ' current' : ''}${isVisited && !isCurrent ? ' complete' : ''}`}
                  key={item.id}
                  type="button"
                  onClick={() => goToStage(item.id)}
                  aria-label={`${item.number} ${item.label}`}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <span className="stage-marker">{isVisited && !isCurrent ? '✓' : item.number}</span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
          <div className="sidebar-bottom">
            <div className="progress-label">
              <span>STAGES VISITED</span>
              <span>{visitedStages.length} / {stages.length}</span>
            </div>
            <div className="progress-track">
              <span style={{ width: `${(visitedStages.length / stages.length) * 100}%` }} />
            </div>
            <div className="session-card">
              <span className="session-icon" aria-hidden="true">✳</span>
              <p>Small steps.<br /><strong>Real understanding.</strong></p>
            </div>
            <span className="sidebar-version">GENERAL PRACTICE SESSION</span>
          </div>
        </aside>

        <div className={`main-area${isSidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
          <header className="topbar">
            <div className="breadcrumb">
              <span>Practice</span>
              <span aria-hidden="true">/</span>
              <strong>Socratic session</strong>
            </div>
            <div className="topbar-actions">
              <button
                className="sidebar-toggle"
                type="button"
                onClick={() => setIsSidebarCollapsed((current) => !current)}
                aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                aria-expanded={!isSidebarCollapsed}
                aria-controls="learning-sidebar"
                title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                <span aria-hidden="true">{isSidebarCollapsed ? '☰' : '⇤'}</span>
              </button>
              <div className="text-size-controls">
                <label htmlFor="text-size-scope">Text size</label>
                <select
                  id="text-size-scope"
                  value={textSizeScope}
                  onChange={(event) => {
                    const scope = event.target.value
                    if (scope === 'overall' || scope === 'tutor' || scope === 'other') {
                      setTextSizeScope(scope)
                    }
                  }}
                  aria-label="Select which text to resize"
                >
                  <option value="overall">Overall app</option>
                  <option value="tutor">Tutor panel</option>
                  <option value="other">Sidebar &amp; learning content</option>
                </select>
                <button
                  type="button"
                  onClick={() => adjustTextSize(-0.1)}
                  disabled={currentTextScale <= 0.8}
                  aria-label="Decrease text size"
                  title="Decrease text size"
                >−</button>
                <output aria-live="polite">{Math.round(currentTextScale * 100)}%</output>
                <button
                  type="button"
                  onClick={() => adjustTextSize(0.1)}
                  disabled={currentTextScale >= 1.6}
                  aria-label="Increase text size"
                  title="Increase text size"
                >+</button>
              </div>
              <span className={`mode-pill${apiKey ? ' connected' : ' disconnected'}`}>
                <span /> {apiKey ? 'Gemini connected' : 'Gemini not connected'}
              </span>
              <button className="key-settings-button" type="button" onClick={openKeyDialog}>
                {apiKey ? 'Change key' : 'Add key'}
              </button>
              <button className="reveal-button" type="button" onClick={revealPattern}>
                <span aria-hidden="true">✦</span> {revealed ? 'Pattern unlocked' : 'Reveal pattern'}
              </button>
              <div className="avatar" aria-label="Learner profile">L</div>
            </div>
          </header>
          <main>
            <div className="page-heading">
              <div>
                <span className="eyebrow">YOUR PRACTICE SESSION</span>
                <h1>Socratic DSA Tutor</h1>
                <p>Work through any problem step by step, or ask a general question.</p>
              </div>
              <div className="problem-meta">
                <span>OPEN SESSION</span>
                <span>·</span>
                <span>{revealed ? 'REVEAL ON' : 'HINTS ONLY'}</span>
              </div>
            </div>

            <div className="workspace">
              <section className="learning-panel" aria-label="Learning activity">
                <div className="problem-card">
                  <div className="problem-card-heading">
                    <div className="problem-icon" aria-hidden="true">⌘</div>
                    <div>
                      <span className="eyebrow">ACTIVE PROBLEM (OPTIONAL)</span>
                      <h2>Paste a problem statement</h2>
                    </div>
                    {problem.trim() && (
                      <button
                        className="text-button source-tag-button"
                        type="button"
                        onClick={() => setProblem('')}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="writing-form">
                    <label className="visually-hidden" htmlFor="problem-statement">
                      Active problem statement
                    </label>
                    <textarea
                      id="problem-statement"
                      value={problem}
                      onChange={(event) => setProblem(event.target.value)}
                      placeholder="Paste any DSA or technical problem statement here to share it with your tutor, or leave blank for general Q&A..."
                      rows={4}
                    />
                  </div>
                </div>
                <section className="stage-card" aria-live="polite">
                  {renderStage()}
                </section>
              </section>

              <aside
                key={panelResetKey}
                ref={tutorPanelRef}
                className={`tutor-panel${isTutorExpanded ? ' expanded' : ''}${isTutorMinimized ? ' minimized' : ''}`}
                style={panelStyle}
                aria-label="Socratic tutor"
                aria-hidden={isTutorMinimized}
                inert={isTutorMinimized}
              >
                <div
                  className="tutor-header"
                  onPointerDown={startTutorDrag}
                  onPointerMove={moveTutorPanel}
                  onPointerUp={stopTutorDrag}
                  onPointerCancel={stopTutorDrag}
                >
                  <span className="drag-grip" aria-hidden="true" />
                  <div className="tutor-avatar" aria-hidden="true">✳</div>
                  <div><h2>Your tutor</h2><span><i /> Here to guide, not give answers</span></div>
                  <div className="tutor-panel-controls">
                    <button
                      className="panel-control"
                      type="button"
                      onClick={() => setIsTutorExpanded((current) => !current)}
                      aria-label={isTutorExpanded ? 'Restore tutor panel size' : 'Expand tutor panel'}
                      title={isTutorExpanded ? 'Restore size' : 'Expand'}
                    >{isTutorExpanded ? '▢' : '□'}</button>
                    <button
                      className="panel-control"
                      type="button"
                      onClick={resetTutorPanel}
                      aria-label="Reset tutor panel size and position"
                      title="Reset size and position"
                    >↺</button>
                    <button
                      className="panel-control"
                      type="button"
                      onClick={() => setIsTutorMinimized(true)}
                      aria-label="Minimize tutor panel"
                      title="Minimize"
                    >−</button>
                    <button
                      className="more-button"
                      type="button"
                      onClick={openKeyDialog}
                      aria-label="Change Gemini API key"
                      title="Change Gemini API key"
                    >···</button>
                  </div>
                </div>
                <div className="guardrail-banner">
                  <span aria-hidden="true">⌑</span>
                  <p>
                    <strong>{revealed ? 'Pattern reveal unlocked' : 'Tutor mode active'}</strong>
                    <br />
                    {revealed
                      ? 'Ask for the formal pattern name, tradeoffs, and examples.'
                      : 'Pattern names and full solutions stay withheld for your active problem until reveal.'}
                  </p>
                </div>
                <div className="conversation" aria-live="polite">
                  <div className="conversation-date">YOUR SESSION</div>
                  {messages.map((message, index) => (
                    <div className={`message-row ${message.role}`} key={`${message.role}-${index}`}>
                      {message.role === 'tutor' && <span className="message-avatar" aria-hidden="true">✳</span>}
                      <div className="message-bubble">{message.text}</div>
                    </div>
                  ))}
                  {isSending && (
                    <div className="message-row tutor" role="status">
                      <span className="message-avatar" aria-hidden="true">✳</span>
                      <div className="message-bubble thinking-message">Gemini is thinking…</div>
                    </div>
                  )}
                </div>
                <div className="prompt-suggestions">
                  <button type="button" disabled={isSending} onClick={() => setDraft('Can I get a small hint?')}>Give me a hint</button>
                  <button type="button" disabled={isSending} onClick={() => setDraft('Am I on the right track?')}>Check my thinking</button>
                </div>
                {chatError && (
                  <div className="chat-error" role="alert">
                    <span>{chatError}</span>
                    <button type="button" onClick={openKeyDialog}>Check API key</button>
                  </div>
                )}
                <form className="chat-form" onSubmit={sendMessage}>
                  <label className="visually-hidden" htmlFor="chat-input">Ask your tutor a question</label>
                  <textarea
                    id="chat-input"
                    rows={2}
                    value={draft}
                    disabled={!apiKey || isSending}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event: KeyboardEvent<HTMLTextAreaElement>) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault()
                        event.currentTarget.form?.requestSubmit()
                      }
                    }}
                    placeholder="Ask a question or type “reveal”..."
                  />
                  <div className="chat-form-footer">
                    <span>{isSending ? 'Waiting for Gemini…' : 'Shift + Enter for a new line'}</span>
                    <button className="send-button" type="submit" disabled={!draft.trim() || isSending || !apiKey} aria-label="Send message">
                      {isSending ? '…' : '↑'}
                    </button>
                  </div>
                </form>
                <p className="tutor-footnote">Gemini 3.5 Flash-Lite · key held in memory only until reload</p>
                {!isTutorExpanded &&
                  resizeHandles.map(({ edge, label }) => (
                    <button
                      key={edge}
                      className={`resize-handle resize-${edge}`}
                      type="button"
                      aria-label={`Resize tutor panel from the ${label}`}
                      onPointerDown={(event) => startTutorResize(edge, event)}
                      onPointerMove={moveTutorResize}
                      onPointerUp={stopTutorResize}
                      onPointerCancel={stopTutorResize}
                      onKeyDown={(event) => resizeTutorWithKeyboard(edge, event)}
                    />
                  ))}
              </aside>
              {isTutorMinimized && (
                <button
                  className="tutor-launcher"
                  type="button"
                  style={panelPositionStyle}
                  onClick={() => setIsTutorMinimized(false)}
                  aria-label="Restore tutor panel"
                >
                  <span className="launcher-mark" aria-hidden="true">✳</span>
                  Your tutor
                  <span className="launcher-count">{messages.length}</span>
                </button>
              )}
            </div>
          </main>
        </div>
      </div>
      {keyDialogOpen && (
        <div className="key-dialog-backdrop" style={textScaleStyle}>
          <section className="key-dialog" role="dialog" aria-modal="true" aria-labelledby="key-dialog-title">
            <div className="key-dialog-mark" aria-hidden="true">✳</div>
            <span className="eyebrow">CONNECT YOUR TUTOR</span>
            <h2 id="key-dialog-title">Add your Gemini API key</h2>
            <p className="key-dialog-description">
              Your key lets Stepwise get tutor replies from Gemini. It is sent to
              the server for each request, never saved, and cleared when you
              reload the page.
            </p>
            <form onSubmit={connectApiKey}>
              <label htmlFor="gemini-api-key">Gemini API key</label>
              <div className="key-input-wrap">
                <input
                  id="gemini-api-key"
                  autoComplete="off"
                  autoFocus
                  type={showApiKey ? 'text' : 'password'}
                  value={keyDraft}
                  onChange={(event) => setKeyDraft(event.target.value)}
                  placeholder="Paste your API key"
                  required
                />
                <button type="button" onClick={() => setShowApiKey((current) => !current)}>
                  {showApiKey ? 'Hide' : 'Show'}
                </button>
              </div>
              {keyError && <p className="key-error" role="alert">{keyError}</p>}
              <button className="button button-primary key-connect-button" disabled={!keyDraft.trim() || isConnecting}>
                {isConnecting ? 'Checking key…' : 'Connect to Gemini'}
              </button>
            </form>
            <a
              className="key-help-link"
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noreferrer"
            >
              Get a Gemini API key <span aria-hidden="true">↗</span>
            </a>
            {apiKey && (
              <button className="key-cancel-button" type="button" onClick={() => setKeyDialogOpen(false)}>
                Back to the session
              </button>
            )}
            <p className="key-security-note">Never paste your key into the tutor chat.</p>
          </section>
        </div>
      )}
    </>
  )
}

export default App
