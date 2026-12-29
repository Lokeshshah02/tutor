import {
  useEffect,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { CodeEditor } from './components/CodeEditor'
import { FloatingPanel } from './components/FloatingPanel'
import { InterviewScorecardModal } from './components/InterviewScorecardModal'
import { useFloatingPanel } from './hooks/useFloatingPanel'
import {
  formatTimer,
  interviewPresets,
  useInterviewTimer,
} from './hooks/useInterviewTimer'
import {
  stages,
  type BruteForceFeedback,
  type GeneratedTestCase,
  type HandTrace,
  type InterviewScorecard,
  type Language,
  type Message,
  type OptimizeFeedback,
  type OptimizeNudge,
  type PlanFeedback,
  type ProblemSummary,
  type StageId,
  type StepAction,
  type ThemeMode,
  type TraceViewMode,
} from './types'
import './App.css'

const hintLadderMeta = [
  { level: 1 as const, label: 'Direction' },
  { level: 2 as const, label: 'Key idea' },
  { level: 3 as const, label: 'Invariant' },
]

type TextSizeScope = 'overall' | 'tutor' | 'other'
type TextScaleVariables = CSSProperties & {
  '--overall-text-scale': number
  '--tutor-text-scale': number
  '--other-text-scale': number
}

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

function normalizeAnswer(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, '')
}

function statusBadgeLabel(status: string) {
  switch (status) {
    case 'solid':
      return 'Solid first approach'
    case 'improved':
      return 'Clear improvement'
    case 'ready':
      return 'Ready for code'
    case 'off-track':
      return 'Needs a rethink'
    default:
      return 'Needs refinement'
  }
}

function App() {
  const tutorPanel = useFloatingPanel({ minWidth: 320, minHeight: 380 })
  const codePanel = useFloatingPanel({ minWidth: 380, minHeight: 300 })
  const interviewTimer = useInterviewTimer(30)

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      return window.localStorage.getItem('stepwise-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })
  const [interviewModeOpen, setInterviewModeOpen] = useState(false)
  const [scorecardOpen, setScorecardOpen] = useState(false)
  const [scorecard, setScorecard] = useState<InterviewScorecard | null>(null)

  const [activeStage, setActiveStage] = useState<StageId>('rephrase')
  const [visitedStages, setVisitedStages] = useState<StageId[]>(['rephrase'])

  // Active problem + generated learning artifacts
  const [problem, setProblem] = useState('')
  const [problemBarOpen, setProblemBarOpen] = useState(false)
  const [summary, setSummary] = useState<ProblemSummary | null>(null)
  const [generatedCases, setGeneratedCases] = useState<GeneratedTestCase[]>([])
  const [caseAnswers, setCaseAnswers] = useState<string[]>([])
  const [caseResults, setCaseResults] = useState<(boolean | null)[]>([])
  const [revealedExpected, setRevealedExpected] = useState<boolean[]>([])
  const [selectedTraceCaseIndex, setSelectedTraceCaseIndex] = useState(0)
  const [handTrace, setHandTrace] = useState<HandTrace | null>(null)
  const [traceViewMode, setTraceViewMode] = useState<TraceViewMode>('table')
  const [traceStep, setTraceStep] = useState(0)
  const [showAllTraceRows, setShowAllTraceRows] = useState(false)
  const [traceNotes, setTraceNotes] = useState('')

  // Learner work & LLM validations
  const [approach, setApproach] = useState('')
  const [bruteForceFeedback, setBruteForceFeedback] = useState<BruteForceFeedback | null>(null)
  const [optimization, setOptimization] = useState('')
  const [hints, setHints] = useState<OptimizeNudge[]>([])
  const [optimizeFeedback, setOptimizeFeedback] = useState<OptimizeFeedback | null>(null)
  const [plan, setPlan] = useState('')
  const [planFeedback, setPlanFeedback] = useState<PlanFeedback | null>(null)
  const [planReady, setPlanReady] = useState(false)
  const [code, setCode] = useState('')
  const [language, setLanguage] = useState<Language>('Python')
  const [isCodeFloating, setIsCodeFloating] = useState(false)
  const [revealed, setRevealed] = useState(false)

  // Step API loading/errors
  const [busyAction, setBusyAction] = useState<StepAction | null>(null)
  const [stepErrors, setStepErrors] = useState<Partial<Record<StepAction, string>>>({})

  // Tutor chat & API key
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'tutor',
      text: 'Paste any problem statement in Step 1 to generate a plain-language summary, tailored test cases, and a visual hand trace—or ask any general question here.',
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

  // Layout & accessibility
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
  const hasProblem = problem.trim().length > 0

  const stageDoneMap: Record<StageId, boolean> = {
    rephrase: summary !== null,
    'test-cases': generatedCases.length > 0,
    'hand-trace': handTrace !== null,
    'brute-force': bruteForceFeedback !== null,
    optimize: optimizeFeedback !== null,
    pseudocode: planReady || planFeedback?.status === 'ready',
    code: code.trim().length > 0,
    reveal: revealed,
  }

  useEffect(() => {
    try {
      window.localStorage.setItem('stepwise-theme', theme)
    } catch {
      // Ignore storage errors in restricted browsing contexts.
    }
    document.documentElement.dataset.theme = theme
  }, [theme])

  function updateProblem(nextProblem: string) {
    setProblem(nextProblem)
    setSummary(null)
    setGeneratedCases([])
    setCaseAnswers([])
    setCaseResults([])
    setRevealedExpected([])
    setSelectedTraceCaseIndex(0)
    setHandTrace(null)
    setTraceStep(0)
    setShowAllTraceRows(false)
    setBruteForceFeedback(null)
    setHints([])
    setOptimizeFeedback(null)
    setPlanFeedback(null)
    setPlanReady(false)
    setScorecard(null)
    setStepErrors({})
  }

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

  async function callStep<T>(
    action: StepAction,
    extra: Record<string, unknown> = {},
  ): Promise<T | null> {
    if (!apiKey) {
      openKeyDialog()
      return null
    }
    if (!problem.trim()) {
      setStepErrors((current) => ({
        ...current,
        [action]: 'Paste a problem statement in Step 1 first.',
      }))
      return null
    }
    if (busyAction) return null

    setBusyAction(action)
    setStepErrors((current) => ({ ...current, [action]: undefined }))
    try {
      const response = await fetch('/api/step', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey,
          action,
          problem: problem.trim(),
          ...extra,
        }),
        signal: AbortSignal.timeout(45_000),
      })
      const payload = await readApiPayload(response)
      if (!response.ok) {
        throw new Error(apiErrorMessage(payload, 'Could not generate this step. Please try again.'))
      }
      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('result' in payload) ||
        !payload.result
      ) {
        throw new Error('Gemini returned an invalid step response. Please try again.')
      }
      return payload.result as T
    } catch (error) {
      setStepErrors((current) => ({
        ...current,
        [action]:
          error instanceof Error
            ? error.message
            : 'Could not reach Gemini. Please try again.',
      }))
      return null
    } finally {
      setBusyAction(null)
    }
  }

  async function generateSummary() {
    const result = await callStep<ProblemSummary>('summarize')
    if (result) {
      setSummary(result)
    }
  }

  async function generateTestCases() {
    const result = await callStep<{ cases: GeneratedTestCase[] }>('test-cases', {
      summary: summary?.summary ?? '',
    })
    if (result?.cases?.length) {
      setGeneratedCases(result.cases)
      setCaseAnswers(result.cases.map(() => ''))
      setCaseResults(result.cases.map(() => null))
      setRevealedExpected(result.cases.map(() => false))
      setSelectedTraceCaseIndex(0)
      setHandTrace(null)
      setTraceStep(0)
      setShowAllTraceRows(false)
    }
  }

  async function generateHandTrace(caseIndex = selectedTraceCaseIndex) {
    const chosenCase = generatedCases[caseIndex] ?? null
    const result = await callStep<HandTrace>('hand-trace', {
      testCase: chosenCase
        ? {
            title: chosenCase.title,
            input: chosenCase.input,
            expected: chosenCase.expected,
          }
        : null,
    })
    if (result) {
      setHandTrace(result)
      setTraceStep(0)
      setShowAllTraceRows(false)
    }
  }

  async function validateBruteForce() {
    const result = await callStep<BruteForceFeedback>('validate-brute-force', {
      approach: approach.trim(),
    })
    if (result) setBruteForceFeedback(result)
  }

  async function fetchNextHint() {
    const nextLevel = hints.length + 1
    if (nextLevel > 3) return
    const result = await callStep<OptimizeNudge>('nudge-optimize', {
      bruteForce: approach.trim(),
      hintLevel: nextLevel,
      previousHints: hints.map((item) => `Level ${item.level} (${item.label}): ${item.hint}`),
    })
    if (result) {
      setHints((current) => [...current, result])
    }
  }

  async function generateScorecard() {
    interviewTimer.pause()
    setScorecardOpen(true)
    const result = await callStep<InterviewScorecard>('interview-scorecard', {
      summary: summary?.summary ?? '',
      bruteForce: approach.trim(),
      optimization: optimization.trim(),
      plan: plan.trim(),
      code: code.trim(),
      language,
      hintsUsed: hints.length,
      elapsedSeconds: interviewTimer.elapsedSeconds,
    })
    if (result) {
      setScorecard(result)
    }
  }

  async function validateOptimization() {
    const result = await callStep<OptimizeFeedback>('validate-optimize', {
      bruteForce: approach.trim(),
      optimization: optimization.trim(),
    })
    if (result) setOptimizeFeedback(result)
  }

  async function validatePlan() {
    const result = await callStep<PlanFeedback>('validate-plan', {
      plan: plan.trim(),
    })
    if (result) {
      setPlanFeedback(result)
      if (result.status === 'ready') {
        setPlanReady(true)
      }
    }
  }

  function checkTestCase(index: number) {
    const target = generatedCases[index]
    if (!target) return
    const isMatch = normalizeAnswer(caseAnswers[index] ?? '') === normalizeAnswer(target.expected)
    setCaseResults((current) => current.map((val, i) => (i === index ? isMatch : val)))
  }

  function askTutor(promptText: string) {
    setDraft(promptText)
    tutorPanel.restore()
  }

  function openCodeFloating() {
    setIsCodeFloating(true)
    codePanel.restore()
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
        notes: activeStage === 'hand-trace' ? traceNotes.trim() : summary?.summary ?? '',
        initialApproach: approach.trim(),
        optimization: optimization.trim(),
        pseudocode: plan.trim(),
        code: code.trim(),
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

  function openKeyDialog() {
    setKeyDraft('')
    setKeyError('')
    setShowApiKey(false)
    setKeyDialogOpen(true)
  }

  function renderStepError(action: StepAction, retry?: () => void) {
    const error = stepErrors[action]
    if (!error) return null
    return (
      <div className="step-error" role="alert">
        <span>{error}</span>
        {retry && (
          <button className="text-button" type="button" onClick={retry}>
            Retry
          </button>
        )}
      </div>
    )
  }

  function renderComplexityComparison() {
    if (!bruteForceFeedback && !optimizeFeedback) return null
    return (
      <div className="complexity-compare" aria-label="Complexity comparison">
        <div className="complexity-box">
          <span className="eyebrow">FIRST APPROACH (STEP 04)</span>
          <div className="complexity-metrics">
            <span className="complexity-badge">
              Time: <strong>{bruteForceFeedback?.timeComplexity ?? '—'}</strong>
            </span>
            <span className="complexity-badge">
              Space: <strong>{bruteForceFeedback?.spaceComplexity ?? '—'}</strong>
            </span>
          </div>
        </div>
        <span className="complexity-arrow" aria-hidden="true">→</span>
        <div className={`complexity-box${optimizeFeedback?.status === 'improved' ? ' complexity-improved' : ''}`}>
          <span className="eyebrow">OPTIMIZED (STEP 05)</span>
          <div className="complexity-metrics">
            <span className="complexity-badge">
              Time: <strong>{optimizeFeedback?.timeComplexity ?? '—'}</strong>
            </span>
            <span className="complexity-badge">
              Space: <strong>{optimizeFeedback?.spaceComplexity ?? '—'}</strong>
            </span>
          </div>
        </div>
      </div>
    )
  }

  function renderMissingProblemNotice() {
    if (hasProblem) return null
    return (
      <div className="coach-note notice-banner">
        <span className="note-icon" aria-hidden="true">!</span>
        <p>
          Paste a problem statement in{' '}
          <button className="inline-link-button" type="button" onClick={() => goToStage('rephrase')}>
            Step 01
          </button>{' '}
          to generate tailored guidance for this step.
        </p>
      </div>
    )
  }

  function renderStage() {
    switch (activeStage) {
      case 'rephrase':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">01 · PLAIN-LANGUAGE SUMMARY</span>
              <h2>Paste your problem to get a clear summary</h2>
              <p>Start with the full problem statement. Stepwise translates it into plain English with zero solution hints.</p>
            </div>
            <div className="writing-form">
              <label htmlFor="problem-statement">Problem statement</label>
              <textarea
                id="problem-statement"
                value={problem}
                onChange={(event) => updateProblem(event.target.value)}
                placeholder="Paste any LeetCode, interview, or DSA problem statement here..."
                rows={6}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!hasProblem || busyAction !== null}
                  onClick={generateSummary}
                >
                  {busyAction === 'summarize'
                    ? 'Summarizing…'
                    : summary
                      ? 'Regenerate summary'
                      : 'Summarize in plain text'}
                  <span aria-hidden="true">→</span>
                </button>
                {hasProblem && (
                  <button
                    className="text-button"
                    type="button"
                    onClick={() => updateProblem('')}
                  >
                    Clear problem
                  </button>
                )}
              </div>
            </div>
            {renderStepError('summarize', generateSummary)}
            {summary && (
              <div className="rephrase-card-block">
                <div className="rephrase-card">
                  <span className="sparkle" aria-hidden="true">✳</span>
                  <div className="summary-content">
                    <span className="feedback-label">Plain-language summary</span>
                    <p>{summary.summary}</p>
                  </div>
                </div>
                {(summary.inputs || summary.goal) && (
                  <div className="summary-grid">
                    {summary.inputs && (
                      <div className="summary-mini-card">
                        <span className="eyebrow">WHAT YOU ARE GIVEN</span>
                        <p>{summary.inputs}</p>
                      </div>
                    )}
                    {summary.goal && (
                      <div className="summary-mini-card">
                        <span className="eyebrow">WHAT TO FIND</span>
                        <p>{summary.goal}</p>
                      </div>
                    )}
                  </div>
                )}
                {summary.keyRules.length > 0 && (
                  <ul className="summary-rules">
                    {summary.keyRules.map((rule, index) => (
                      <li key={`${index}-${rule}`}>{rule}</li>
                    ))}
                  </ul>
                )}
                <div className="stage-actions">
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => {
                      goToStage('test-cases')
                      if (generatedCases.length === 0 && busyAction === null && apiKey) {
                        void generateTestCases()
                      }
                    }}
                  >
                    Next: Generate test cases <span aria-hidden="true">→</span>
                  </button>
                </div>
              </div>
            )}
          </>
        )

      case 'test-cases':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">02 · TEST YOUR UNDERSTANDING</span>
              <h2>Practice with tailored test cases</h2>
              <p>Generated from your problem statement to highlight normal, minimal, and tricky edge cases.</p>
            </div>
            {renderMissingProblemNotice()}
            <div className="stage-actions section-actions-top">
              <button
                className="button button-primary"
                type="button"
                disabled={!hasProblem || busyAction !== null}
                onClick={generateTestCases}
              >
                {busyAction === 'test-cases'
                  ? 'Generating test cases…'
                  : generatedCases.length > 0
                    ? 'Regenerate test cases'
                    : 'Generate test cases'}
                <span aria-hidden="true">→</span>
              </button>
              {generatedCases.length > 0 && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => goToStage('hand-trace')}
                >
                  Next: Trace it by hand →
                </button>
              )}
            </div>
            {renderStepError('test-cases', generateTestCases)}
            {generatedCases.length > 0 && (
              <div className="case-list">
                {generatedCases.map((testCase, index) => (
                  <article className="case-card" key={`${testCase.title}-${index}`}>
                    <div className="case-title-row">
                      <div className="case-number">{String(index + 1).padStart(2, '0')}</div>
                      <div>
                        <h3>{testCase.title}</h3>
                        <span className="case-kind">{testCase.kind}</span>
                      </div>
                      {caseResults[index] === true && (
                        <span className="case-correct" aria-label="Correct">✓</span>
                      )}
                    </div>
                    <div className="case-data-single">
                      <span className="case-label">Input</span>
                      <pre className="case-input-block"><code>{testCase.input}</code></pre>
                    </div>
                    {testCase.hint && <p className="case-hint">{testCase.hint}</p>}
                    <form
                      className="case-answer"
                      onSubmit={(event) => {
                        event.preventDefault()
                        checkTestCase(index)
                      }}
                    >
                      <label htmlFor={`case-answer-${index}`}>Your expected output</label>
                      <div className="answer-controls">
                        <input
                          id={`case-answer-${index}`}
                          value={caseAnswers[index] ?? ''}
                          onChange={(event) => {
                            const nextVal = event.target.value
                            setCaseAnswers((current) =>
                              current.map((val, i) => (i === index ? nextVal : val)),
                            )
                            setCaseResults((current) =>
                              current.map((val, i) => (i === index ? null : val)),
                            )
                          }}
                          placeholder="Type what you expect..."
                        />
                        <button className="button button-small" type="submit">
                          Check
                        </button>
                        <button
                          className="text-button"
                          type="button"
                          onClick={() =>
                            setRevealedExpected((current) =>
                              current.map((val, i) => (i === index ? !val : val)),
                            )
                          }
                        >
                          {revealedExpected[index] ? 'Hide' : 'Show'} answer
                        </button>
                      </div>
                      {caseResults[index] === false && (
                        <span className="answer-feedback">
                          Not an exact match — double-check formatting or trace it in Step 03.
                        </span>
                      )}
                      {caseResults[index] === true && (
                        <span className="answer-feedback answer-correct">
                          Exact match. Nice trace.
                        </span>
                      )}
                      {revealedExpected[index] && (
                        <p className="expected-reveal">
                          <span>Expected:</span> <code>{testCase.expected}</code>
                        </p>
                      )}
                    </form>
                  </article>
                ))}
              </div>
            )}
          </>
        )

      case 'hand-trace': {
        const visibleRows = handTrace
          ? showAllTraceRows
            ? handTrace.rows
            : handTrace.rows.slice(0, traceStep + 1)
          : []
        const activeRow = handTrace ? handTrace.rows[traceStep] : null
        const atEnd = handTrace ? traceStep >= handTrace.rows.length - 1 : false

        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">03 · VISUAL HAND TRACE</span>
              <h2>Step through how the problem unfolds</h2>
              <p>Generate an interactive step-by-step table to see how state changes at each iteration.</p>
            </div>
            {renderMissingProblemNotice()}
            {generatedCases.length > 0 && (
              <div className="trace-case-picker" role="group" aria-label="Choose a test case to trace">
                {generatedCases.map((testCase, index) => (
                  <button
                    key={`${testCase.title}-${index}`}
                    type="button"
                    className={`picker-chip${selectedTraceCaseIndex === index ? ' active' : ''}`}
                    onClick={() => setSelectedTraceCaseIndex(index)}
                  >
                    {String(index + 1).padStart(2, '0')} · {testCase.title}
                  </button>
                ))}
              </div>
            )}
            <div className="stage-actions section-actions-top">
              <button
                className="button button-primary"
                type="button"
                disabled={!hasProblem || busyAction !== null}
                onClick={() => generateHandTrace(selectedTraceCaseIndex)}
              >
                {busyAction === 'hand-trace'
                  ? 'Building trace table…'
                  : handTrace
                    ? 'Regenerate trace'
                    : 'Generate hand-trace table'}
                <span aria-hidden="true">→</span>
              </button>
              {handTrace && (
                <button
                  className="text-button"
                  type="button"
                  onClick={() => goToStage('brute-force')}
                >
                  Next: Try a first approach →
                </button>
              )}
            </div>
            {renderStepError('hand-trace', () => generateHandTrace(selectedTraceCaseIndex))}
            {handTrace && (
              <div className="trace-board">
                <div className="trace-topline">
                  <div>
                    <span className="trace-dot" />
                    <strong>{handTrace.title}</strong>
                  </div>
                  <div className="trace-topline-actions">
                    <div className="trace-view-toggle" role="group" aria-label="Trace view mode">
                      <button
                        className={`view-toggle-btn${traceViewMode === 'table' ? ' active' : ''}`}
                        type="button"
                        aria-pressed={traceViewMode === 'table'}
                        onClick={() => setTraceViewMode('table')}
                      >
                        Table
                      </button>
                      <button
                        className={`view-toggle-btn${traceViewMode === 'flow' ? ' active' : ''}`}
                        type="button"
                        aria-pressed={traceViewMode === 'flow'}
                        onClick={() => setTraceViewMode('flow')}
                      >
                        Flow cards
                      </button>
                    </div>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => setShowAllTraceRows((current) => !current)}
                    >
                      {showAllTraceRows ? 'Step mode' : 'Show all'}
                    </button>
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => {
                        setShowAllTraceRows(false)
                        setTraceStep(0)
                      }}
                    >
                      Reset
                    </button>
                  </div>
                </div>
                {handTrace.summary && <p className="trace-summary">{handTrace.summary}</p>}
                {traceViewMode === 'table' ? (
                  <div className="trace-table-wrap">
                    <table className="trace-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Action</th>
                          {handTrace.columns.map((column) => (
                            <th key={column}>{column}</th>
                          ))}
                          <th>Why</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRows.map((row, index) => {
                          const isCurrent = !showAllTraceRows && index === traceStep
                          return (
                            <tr
                              key={`${index}-${row.action}`}
                              className={isCurrent ? 'trace-row-active' : undefined}
                              onClick={() => {
                                setShowAllTraceRows(false)
                                setTraceStep(index)
                              }}
                            >
                              <td className="trace-step-num">{index + 1}</td>
                              <td className="trace-action-cell">{row.action}</td>
                              {handTrace.columns.map((_, colIndex) => (
                                <td key={colIndex} className="trace-state-cell">
                                  {row.cells[colIndex] ?? '—'}
                                </td>
                              ))}
                              <td className="trace-note-cell">{row.note}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="trace-flow-list">
                    {visibleRows.map((row, index) => {
                      const isCurrent = !showAllTraceRows && index === traceStep
                      return (
                        <div className="trace-flow-item" key={`${index}-${row.action}`}>
                          <button
                            type="button"
                            className={`trace-flow-card${isCurrent ? ' active' : ''}`}
                            onClick={() => {
                              setShowAllTraceRows(false)
                              setTraceStep(index)
                            }}
                          >
                            <div className="trace-flow-head">
                              <span className="case-number">{String(index + 1).padStart(2, '0')}</span>
                              <strong>{row.action}</strong>
                            </div>
                            <div className="trace-flow-states">
                              {handTrace.columns.map((column, colIndex) => (
                                <div className="trace-flow-state" key={column}>
                                  <span>{column}</span>
                                  <code>{row.cells[colIndex] ?? '—'}</code>
                                </div>
                              ))}
                            </div>
                            {row.note && <p className="trace-flow-note">{row.note}</p>}
                          </button>
                          {index < visibleRows.length - 1 && (
                            <span className="trace-flow-arrow" aria-hidden="true">↓</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
                <div className="trace-action">
                  <div className="trace-step-controls">
                    <button
                      className="button button-small"
                      type="button"
                      disabled={showAllTraceRows || traceStep === 0}
                      onClick={() => setTraceStep((current) => Math.max(0, current - 1))}
                    >
                      ← Prev
                    </button>
                    <span className="trace-counter">
                      {showAllTraceRows
                        ? `All ${handTrace.rows.length} steps shown`
                        : `Step ${traceStep + 1} of ${handTrace.rows.length}`}
                    </span>
                    {!atEnd && !showAllTraceRows ? (
                      <button
                        className="button button-primary"
                        type="button"
                        onClick={() =>
                          setTraceStep((current) =>
                            Math.min(handTrace.rows.length - 1, current + 1),
                          )
                        }
                      >
                        Next step <span aria-hidden="true">→</span>
                      </button>
                    ) : (
                      <button
                        className="button button-primary"
                        type="button"
                        onClick={() => goToStage('brute-force')}
                      >
                        Try a first approach <span aria-hidden="true">→</span>
                      </button>
                    )}
                  </div>
                </div>
                {activeRow && !showAllTraceRows && (
                  <div className="trace-feedback">
                    <strong>Step {traceStep + 1}:</strong> {activeRow.note}
                  </div>
                )}
              </div>
            )}
            <div className="writing-form trace-scratchpad">
              <label htmlFor="trace-notes">Your own trace notes (optional)</label>
              <textarea
                id="trace-notes"
                value={traceNotes}
                onChange={(event) => setTraceNotes(event.target.value)}
                placeholder="Jot down anything you noticed while tracing..."
                rows={3}
              />
            </div>
          </>
        )
      }

      case 'brute-force':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">04 · VALIDATE YOUR FIRST APPROACH</span>
              <h2>How would you solve it first?</h2>
              <p>Describe your simplest working idea. Stepwise validates correctness and spots repeated work.</p>
            </div>
            {renderMissingProblemNotice()}
            <div className="writing-form">
              <label htmlFor="approach">Your first approach</label>
              <textarea
                id="approach"
                value={approach}
                onChange={(event) => {
                  setApproach(event.target.value)
                  setBruteForceFeedback(null)
                }}
                placeholder="What would you check first? What loops or repeated scans would you do?"
                rows={6}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!hasProblem || !approach.trim() || busyAction !== null}
                  onClick={validateBruteForce}
                >
                  {busyAction === 'validate-brute-force' ? 'Validating…' : 'Validate my approach'}
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
            {renderStepError('validate-brute-force', validateBruteForce)}
            {bruteForceFeedback && (
              <div
                className={`feedback-card${bruteForceFeedback.status === 'solid' ? ' feedback-success' : ''}`}
              >
                <span className="feedback-label">
                  {statusBadgeLabel(bruteForceFeedback.status)}
                </span>
                <div className="complexity-metrics inline-complexity">
                  <span className="complexity-badge">
                    Time: <strong>{bruteForceFeedback.timeComplexity}</strong>
                  </span>
                  <span className="complexity-badge">
                    Space: <strong>{bruteForceFeedback.spaceComplexity}</strong>
                  </span>
                </div>
                <p>{bruteForceFeedback.feedback}</p>
                {bruteForceFeedback.bottleneck && (
                  <p className="feedback-detail">
                    <strong>Repeated work / cost:</strong> {bruteForceFeedback.bottleneck}
                  </p>
                )}
                {bruteForceFeedback.guidingQuestion && (
                  <p className="feedback-question">
                    <strong>Think about:</strong> {bruteForceFeedback.guidingQuestion}
                  </p>
                )}
                <button
                  className="text-button"
                  type="button"
                  onClick={() => goToStage('optimize')}
                >
                  Next: Find a better way →
                </button>
              </div>
            )}
          </>
        )

      case 'optimize': {
        const nextHintMeta = hintLadderMeta[hints.length]
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">05 · OPTIMIZE &amp; VALIDATE</span>
              <h2>Can you reduce the repeated work?</h2>
              <p>Compare complexity with your first approach, or unlock up to 3 progressive hints if stuck.</p>
            </div>
            {renderMissingProblemNotice()}
            {renderComplexityComparison()}
            <div className="hint-ladder">
              <div className="hint-ladder-header">
                <div className="hint-ladder-steps" role="list" aria-label="Progressive hint levels">
                  {hintLadderMeta.map((step) => {
                    const unlocked = hints.some((item) => item.level === step.level)
                    return (
                      <span
                        role="listitem"
                        key={step.level}
                        className={`hint-rung${unlocked ? ' unlocked' : ''}`}
                      >
                        {unlocked ? '✓' : step.level} {step.label}
                      </span>
                    )
                  })}
                </div>
                <span className="hint-count">{hints.length} / 3 used</span>
              </div>
              {nextHintMeta ? (
                <button
                  className="button button-small"
                  type="button"
                  disabled={!hasProblem || busyAction !== null}
                  onClick={fetchNextHint}
                >
                  {busyAction === 'nudge-optimize'
                    ? 'Unlocking hint…'
                    : `Unlock hint ${nextHintMeta.level}: ${nextHintMeta.label}`}
                </button>
              ) : (
                <span className="hint-max-note">All 3 hint levels unlocked.</span>
              )}
            </div>
            {renderStepError('nudge-optimize', fetchNextHint)}
            {hints.length > 0 && (
              <div className="hint-stack">
                {hints.map((item) => (
                  <div className="hint-card" key={item.level}>
                    <span className="hint-mark" aria-hidden="true">{item.level}</span>
                    <div>
                      <span className="feedback-label">
                        Hint {item.level} · {item.label}
                      </span>
                      <p>{item.hint}</p>
                      {item.question && (
                        <p className="feedback-question">{item.question}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="writing-form optimize-form">
              <label htmlFor="optimization">Your improved approach</label>
              <textarea
                id="optimization"
                value={optimization}
                onChange={(event) => {
                  setOptimization(event.target.value)
                  setOptimizeFeedback(null)
                }}
                placeholder="How would you avoid the repeated work or bottleneck?"
                rows={6}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!hasProblem || !optimization.trim() || busyAction !== null}
                  onClick={validateOptimization}
                >
                  {busyAction === 'validate-optimize' ? 'Validating…' : 'Validate better approach'}
                  <span aria-hidden="true">→</span>
                </button>
              </div>
            </div>
            {renderStepError('validate-optimize', validateOptimization)}
            {optimizeFeedback && (
              <div
                className={`feedback-card${optimizeFeedback.status === 'improved' ? ' feedback-success' : ''}`}
              >
                <span className="feedback-label">
                  {statusBadgeLabel(optimizeFeedback.status)}
                </span>
                <div className="complexity-metrics inline-complexity">
                  <span className="complexity-badge">
                    Time: <strong>{optimizeFeedback.timeComplexity}</strong>
                  </span>
                  <span className="complexity-badge">
                    Space: <strong>{optimizeFeedback.spaceComplexity}</strong>
                  </span>
                </div>
                <p>{optimizeFeedback.feedback}</p>
                {optimizeFeedback.remainingGap && (
                  <p className="feedback-detail">
                    <strong>Still to check:</strong> {optimizeFeedback.remainingGap}
                  </p>
                )}
                {optimizeFeedback.guidingQuestion && (
                  <p className="feedback-question">
                    <strong>Think about:</strong> {optimizeFeedback.guidingQuestion}
                  </p>
                )}
                <button
                  className="text-button"
                  type="button"
                  onClick={() => goToStage('pseudocode')}
                >
                  Next: Write your plan →
                </button>
              </div>
            )}
          </>
        )
      }

      case 'pseudocode':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">06 · PLAN / PSEUDOCODE SYNTAX</span>
              <h2>Explain your exact steps before coding</h2>
              <p>Write a clean, language-independent plan. Stepwise checks logic and edge cases without rewriting it.</p>
            </div>
            {renderMissingProblemNotice()}
            <div className="writing-form">
              <label htmlFor="plan">Your pseudocode / step-by-step plan</label>
              <textarea
                id="plan"
                className="mono-textarea"
                value={plan}
                onChange={(event) => {
                  setPlan(event.target.value)
                  setPlanFeedback(null)
                  setPlanReady(false)
                }}
                placeholder={'1. Initialize state...\n2. Loop through...\n3. Handle edge case...\n4. Return result'}
                rows={8}
              />
              <div className="stage-actions">
                <button
                  className="button button-primary"
                  type="button"
                  disabled={!hasProblem || !plan.trim() || busyAction !== null}
                  onClick={validatePlan}
                >
                  {busyAction === 'validate-plan' ? 'Validating plan…' : 'Validate my plan'}
                  <span aria-hidden="true">→</span>
                </button>
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setPlanReady(true)
                    goToStage('code')
                  }}
                >
                  Skip to code editor →
                </button>
              </div>
            </div>
            {renderStepError('validate-plan', validatePlan)}
            {planFeedback && (
              <div
                className={`feedback-card${planFeedback.status === 'ready' ? ' feedback-success' : ''}`}
              >
                <span className="feedback-label">{statusBadgeLabel(planFeedback.status)}</span>
                <p>{planFeedback.feedback}</p>
                {planFeedback.edgeCases.length > 0 && (
                  <ul className="summary-rules feedback-list">
                    {planFeedback.edgeCases.map((item, index) => (
                      <li key={`${index}-${item}`}>{item}</li>
                    ))}
                  </ul>
                )}
                {planFeedback.guidingQuestion && (
                  <p className="feedback-question">
                    <strong>Check:</strong> {planFeedback.guidingQuestion}
                  </p>
                )}
                <button
                  className="text-button"
                  type="button"
                  onClick={() => {
                    setPlanReady(true)
                    goToStage('code')
                  }}
                >
                  Open the code editor →
                </button>
              </div>
            )}
          </>
        )

      case 'code':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">07 · CODE WORKSPACE</span>
              <h2>Write your code</h2>
              <p>A proper monospace editor with line numbers and indentation. Pop it out to float, expand, and resize while you code.</p>
            </div>
            {isCodeFloating ? (
              <div className="docked-placeholder">
                <span className="sparkle" aria-hidden="true">{'</>'}</span>
                <div>
                  <strong>Code editor is floating</strong>
                  <p>Drag, expand, or resize it from any edge or corner while reading your steps or chatting with the tutor.</p>
                </div>
                <div className="stage-actions">
                  <button
                    className="button button-small"
                    type="button"
                    onClick={() => codePanel.restore()}
                  >
                    Show editor
                  </button>
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => setIsCodeFloating(false)}
                  >
                    Dock inline
                  </button>
                </div>
              </div>
            ) : (
              <CodeEditor
                code={code}
                language={language}
                onChange={setCode}
                onLanguageChange={setLanguage}
                onPopOut={openCodeFloating}
                onAskTutor={() =>
                  askTutor(`Please review my ${language} code for bugs, edge cases, and clarity without naming the formal pattern yet.`)
                }
              />
            )}
            <div className="stage-actions code-stage-footer">
              <button
                className="button button-primary"
                type="button"
                onClick={revealPattern}
              >
                Reveal the pattern <span aria-hidden="true">→</span>
              </button>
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
                    onClick={() =>
                      askTutor(
                        'Now that reveal is unlocked, name the formal pattern behind my problem, connect it to my reasoning, and share practical software examples.',
                      )
                    }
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
      <div className="app-shell" data-theme={theme} style={textScaleStyle} inert={keyDialogOpen || scorecardOpen}>
        <aside id="learning-sidebar" className={`sidebar${isSidebarCollapsed ? ' collapsed' : ''}`}>
          <a className="brand" href="#" aria-label="Stepwise home">
            <span className="brand-mark" aria-hidden="true">s</span>
            <span>stepwise<span className="brand-dot">.</span></span>
          </a>
          <div className="sidebar-section-label">YOUR LEARNING PATH</div>
          <nav className="stage-nav" aria-label="Learning stages">
            {stages.map((item) => {
              const isCurrent = activeStage === item.id
              const isDone = stageDoneMap[item.id]
              const isVisited = visitedStages.includes(item.id)
              return (
                <button
                  className={`stage-link${isCurrent ? ' current' : ''}${(isDone || isVisited) && !isCurrent ? ' complete' : ''}`}
                  key={item.id}
                  type="button"
                  onClick={() => goToStage(item.id)}
                  aria-label={`${item.number} ${item.label}`}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <span className="stage-marker">{isDone && !isCurrent ? '✓' : item.number}</span>
                  <span>{item.label}</span>
                </button>
              )
            })}
          </nav>
          <div className="sidebar-bottom">
            <div className="progress-label">
              <span>STAGES COMPLETED</span>
              <span>{Object.values(stageDoneMap).filter(Boolean).length} / {stages.length}</span>
            </div>
            <div className="progress-track">
              <span
                style={{
                  width: `${(Object.values(stageDoneMap).filter(Boolean).length / stages.length) * 100}%`,
                }}
              />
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
              <strong>{activeStageLabel}</strong>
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
              <button
                className={`interview-toggle-button${interviewModeOpen || interviewTimer.isRunning ? ' active' : ''}`}
                type="button"
                onClick={() => setInterviewModeOpen((current) => !current)}
                aria-expanded={interviewModeOpen}
              >
                <span aria-hidden="true">◷</span>{' '}
                {interviewTimer.isRunning
                  ? formatTimer(interviewTimer.secondsLeft)
                  : 'Interview'}
              </button>
              <button
                className="theme-toggle-button"
                type="button"
                onClick={() => setTheme((current) => (current === 'dark' ? 'light' : 'dark'))}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              >
                <span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span>
              </button>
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
                <p>Paste a problem, reason through it step by step, and get guided feedback.</p>
              </div>
              <div className="problem-meta">
                <span>OPEN SESSION</span>
                <span>·</span>
                <span>{revealed ? 'REVEAL ON' : 'HINTS ONLY'}</span>
              </div>
            </div>

            {interviewModeOpen && (
              <div className="interview-bar" role="region" aria-label="Mock interview timer">
                <div className="interview-bar-left">
                  <span className="eyebrow">MOCK INTERVIEW</span>
                  <div className="interview-presets" role="group" aria-label="Timer duration">
                    {interviewPresets.map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        className={`picker-chip${interviewTimer.durationMinutes === minutes ? ' active' : ''}`}
                        onClick={() => interviewTimer.selectDuration(minutes)}
                      >
                        {minutes}m
                      </button>
                    ))}
                  </div>
                </div>
                <div className="interview-timer-readout">
                  <strong
                    className={
                      interviewTimer.isDone
                        ? 'timer-done'
                        : interviewTimer.isLow
                          ? 'timer-low'
                          : undefined
                    }
                  >
                    {formatTimer(interviewTimer.secondsLeft)}
                  </strong>
                  <span className="interview-hint-stat">Hints: {hints.length}/3</span>
                </div>
                <div className="interview-bar-actions">
                  <button
                    className="button button-small"
                    type="button"
                    onClick={interviewTimer.toggle}
                  >
                    {interviewTimer.isRunning ? 'Pause' : interviewTimer.isDone ? 'Restart' : 'Start'}
                  </button>
                  <button
                    className="button button-small"
                    type="button"
                    onClick={interviewTimer.reset}
                  >
                    Reset
                  </button>
                  <button
                    className="button button-primary"
                    type="button"
                    disabled={!hasProblem || busyAction === 'interview-scorecard'}
                    onClick={generateScorecard}
                  >
                    {busyAction === 'interview-scorecard' ? 'Scoring…' : 'End & scorecard'}
                  </button>
                </div>
              </div>
            )}

            <div className="workspace">
              <section className="learning-panel" aria-label="Learning activity">
                {activeStage !== 'rephrase' && hasProblem && (
                  <div className="problem-bar">
                    <button
                      className="problem-bar-toggle"
                      type="button"
                      aria-expanded={problemBarOpen}
                      onClick={() => setProblemBarOpen((current) => !current)}
                    >
                      <span className="problem-bar-label">PROBLEM</span>
                      <span className="problem-bar-preview">
                        {summary?.summary ?? problem}
                      </span>
                      <span className="problem-bar-action">
                        {problemBarOpen ? 'Hide' : 'Show'}
                      </span>
                    </button>
                    {problemBarOpen && (
                      <div className="problem-bar-body">
                        <p>{problem}</p>
                        <button
                          className="text-button"
                          type="button"
                          onClick={() => goToStage('rephrase')}
                        >
                          Edit in Step 01 →
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <section className="stage-card" aria-live="polite">
                  {renderStage()}
                </section>
              </section>

              <FloatingPanel
                controller={tutorPanel}
                className="tutor-panel"
                ariaLabel="Socratic tutor"
                panelName="tutor panel"
                icon="✳"
                title="Your tutor"
                subtitle={
                  <>
                    <i /> Here to guide, not give answers
                  </>
                }
                headerActions={
                  <button
                    className="more-button"
                    type="button"
                    onClick={openKeyDialog}
                    aria-label="Change Gemini API key"
                    title="Change Gemini API key"
                  >
                    ···
                  </button>
                }
                launcherLabel="Your tutor"
                launcherBadge={messages.length}
              >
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
              </FloatingPanel>

              {isCodeFloating && (
                <FloatingPanel
                  controller={codePanel}
                  className="code-floating-panel"
                  ariaLabel="Floating code editor"
                  panelName="code editor"
                  icon="{}"
                  title="Code editor"
                  subtitle={`${language} · drag or resize to fit`}
                  launcherLabel="Code editor"
                  launcherClassName="code-launcher"
                >
                  <div className="code-floating-body">
                    <CodeEditor
                      code={code}
                      language={language}
                      onChange={setCode}
                      onLanguageChange={setLanguage}
                      onDock={() => setIsCodeFloating(false)}
                      isFloating
                      onAskTutor={() =>
                        askTutor(`Please review my ${language} code for bugs, edge cases, and clarity without naming the formal pattern yet.`)
                      }
                    />
                  </div>
                </FloatingPanel>
              )}
            </div>
          </main>
        </div>
      </div>

      <InterviewScorecardModal
        open={scorecardOpen}
        loading={busyAction === 'interview-scorecard'}
        error={stepErrors['interview-scorecard']}
        scorecard={scorecard}
        elapsedSeconds={interviewTimer.elapsedSeconds}
        hintsUsed={hints.length}
        onClose={() => setScorecardOpen(false)}
        onRetry={generateScorecard}
      />

      {keyDialogOpen && (
        <div className="key-dialog-backdrop" data-theme={theme} style={textScaleStyle}>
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
