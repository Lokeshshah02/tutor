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
  { id: 'pseudocode', label: 'Validate your plan', number: '06' },
  { id: 'code', label: 'Write the code', number: '07' },
  { id: 'reveal', label: 'Reveal the pattern', number: '08' },
] as const

type StageId = (typeof stages)[number]['id']
type Language = 'Python' | 'Java' | 'Go'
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

const testCases = [
  {
    title: 'A chain that works',
    kind: 'Happy path',
    supplies: 'yeast, flour, meat',
    recipes: 'bread needs yeast + flour\nsandwich needs bread + meat',
    expected: 'bread, sandwich',
    hint: 'One finished dish can become an ingredient for another.',
  },
  {
    title: 'One ingredient is missing',
    kind: 'Missing input',
    supplies: 'bun, patty',
    recipes: 'burger needs bun + patty + cheese',
    expected: 'nothing',
    hint: 'Check whether every requirement is available.',
  },
  {
    title: 'Two dishes depend on each other',
    kind: 'Edge case',
    supplies: 'flour, water',
    recipes: 'dough needs starter + flour\nstarter needs dough + water',
    expected: 'nothing',
    hint: 'Neither dish can get started from the available supplies.',
  },
] as const

const traceSteps = [
  {
    item: 'yeast',
    note: 'Bread is still waiting for one more ingredient.',
    bread: 1,
    sandwich: 2,
    queue: ['flour', 'meat'],
  },
  {
    item: 'flour',
    note: 'Bread is ready, so add it to the line of available ingredients.',
    bread: 0,
    sandwich: 2,
    queue: ['meat', 'bread'],
  },
  {
    item: 'meat',
    note: 'Sandwich is now waiting only for bread.',
    bread: 0,
    sandwich: 1,
    queue: ['bread'],
  },
  {
    item: 'bread',
    note: 'Sandwich is ready. Nothing else is waiting, so the line is empty.',
    bread: 0,
    sandwich: 0,
    queue: [],
  },
] as const

const codeExamples: Record<Language, string> = {
  Python: `from collections import defaultdict, deque

def find_all_recipes(recipes, ingredients, supplies):
    dependents = defaultdict(list)
    waiting = {}

    for recipe, items in zip(recipes, ingredients):
        waiting[recipe] = len(items)
        for item in items:
            dependents[item].append(recipe)

    queue = deque(supplies)
    made = []
    while queue:
        item = queue.popleft()
        for recipe in dependents[item]:
            waiting[recipe] -= 1
            if waiting[recipe] == 0:
                made.append(recipe)
                queue.append(recipe)
    return made`,
  Java: `import java.util.*;

class Solution {
    public List<String> findAllRecipes(
            List<String> recipes, List<List<String>> ingredients, List<String> supplies) {
        Map<String, List<String>> dependents = new HashMap<>();
        Map<String, Integer> waiting = new HashMap<>();
        Queue<String> queue = new ArrayDeque<>(supplies);
        List<String> made = new ArrayList<>();

        for (int i = 0; i < recipes.size(); i++) {
            String recipe = recipes.get(i);
            waiting.put(recipe, ingredients.get(i).size());
            for (String item : ingredients.get(i)) {
                dependents.computeIfAbsent(item, key -> new ArrayList<>()).add(recipe);
            }
        }

        while (!queue.isEmpty()) {
            String item = queue.remove();
            for (String recipe : dependents.getOrDefault(item, List.of())) {
                int left = waiting.merge(recipe, -1, Integer::sum);
                if (left == 0) {
                    made.add(recipe);
                    queue.add(recipe);
                }
            }
        }
        return made;
    }
}`,
  Go: `func findAllRecipes(recipes []string, ingredients [][]string, supplies []string) []string {
    dependents := map[string][]string{}
    waiting := map[string]int{}
    queue := append([]string{}, supplies...)
    made := []string{}

    for i, recipe := range recipes {
        waiting[recipe] = len(ingredients[i])
        for _, item := range ingredients[i] {
            dependents[item] = append(dependents[item], recipe)
        }
    }

    for len(queue) > 0 {
        item := queue[0]
        queue = queue[1:]
        for _, recipe := range dependents[item] {
            waiting[recipe]--
            if waiting[recipe] == 0 {
                made = append(made, recipe)
                queue = append(queue, recipe)
            }
        }
    }
    return made
}`,
}

type Message = { role: 'tutor' | 'you'; text: string }

const problemStatement =
  'You are given a list of recipes and the ingredients each one needs, plus the supplies you already have. A recipe can use another recipe as an ingredient. Find every recipe you can make.'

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
  const [furthestStage, setFurthestStage] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [caseAnswers, setCaseAnswers] = useState(['', '', ''])
  const [checkedCases, setCheckedCases] = useState<boolean[]>([false, false, false])
  const [traceStep, setTraceStep] = useState(0)
  const [approach, setApproach] = useState('')
  const [approachSubmitted, setApproachSubmitted] = useState(false)
  const [plan, setPlan] = useState('')
  const [planFeedback, setPlanFeedback] = useState('')
  const [planValidated, setPlanValidated] = useState(false)
  const [language, setLanguage] = useState<Language>('Python')
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'tutor',
      text: 'I’ll help you reason it out one step at a time. The code stays locked until your plan is checked, and the formal pattern stays hidden until you reveal it.',
    },
  ])
  const [draft, setDraft] = useState('')
  const [copyStatus, setCopyStatus] = useState('')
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

  const allCasesCorrect =
    testCases.every((_, index) => checkedCases[index] === true)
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
    const nextIndex = stages.findIndex((item) => item.id === stage)
    if (nextIndex <= furthestStage || revealed) {
      setActiveStage(stage)
    }
  }

  function advanceTo(stage: StageId) {
    const nextIndex = stages.findIndex((item) => item.id === stage)
    setActiveStage(stage)
    setFurthestStage((current) => Math.max(current, nextIndex))
  }

  function revealPattern() {
    setRevealed(true)
    advanceTo('reveal')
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

  function checkCase(index: number) {
    const answer = caseAnswers[index].trim().toLowerCase().replace(/\s+/g, '')
    const expected = testCases[index].expected.replace(/\s+/g, '')
    setCheckedCases((current) => {
      const next = [...current]
      next[index] = answer === expected
      return next
    })
  }

  function validatePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalized = plan.toLowerCase()
    const mentionsQueue = normalized.includes('queue') || normalized.includes('line')
    const mentionsLookup = normalized.includes('map') || normalized.includes('lookup')
    const mentionsWaiting =
      normalized.includes('count') ||
      normalized.includes('wait') ||
      normalized.includes('depend')

    if (plan.trim().length < 30 || !mentionsQueue || !mentionsLookup || !mentionsWaiting) {
      setPlanValidated(false)
      setPlanFeedback(
        'Your plan is on the right track. Make sure it explains what goes in the queue, how you track what each recipe is waiting for, and how an ingredient finds the recipes that need it.',
      )
      return
    }

    setPlanValidated(true)
    setPlanFeedback(
      'The local checklist found a queue, a waiting count, and a direct lookup. It cannot confirm full correctness, so review your steps carefully. The code drawer is unlocked.',
    )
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
        { role: 'tutor', text: 'You asked to reveal the pattern. The final stage is now unlocked.' },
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
        planValidated,
        problem: problemStatement,
        initialApproach: approach,
        pseudocode: plan,
        handTraceStep: traceStep,
        completedCases: testCases
          .filter((_, index) => checkedCases[index])
          .map((testCase) => testCase.title),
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

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(codeExamples[language])
      setCopyStatus('Copied to clipboard')
    } catch {
      setCopyStatus('Clipboard access is unavailable. Select the code to copy it.')
    }
  }

  function renderStage() {
    switch (activeStage) {
      case 'rephrase':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">01 · PLAIN-LANGUAGE REPHRASE</span>
              <h2>What is the problem really asking?</h2>
              <p>Let’s make sure the goal is clear before we think about a solution.</p>
            </div>
            <div className="rephrase-card">
              <span className="sparkle" aria-hidden="true">✳</span>
              <p>
                Imagine a kitchen. Some ingredients are already on the counter.
                Each dish needs certain ingredients, and a finished dish can
                help you make another one. Which dishes can you eventually make?
              </p>
            </div>
            <div className="coach-note">
              <span className="note-icon" aria-hidden="true">i</span>
              <p>No solution hints yet. First, put the problem into your own words.</p>
            </div>
            <button className="button button-primary" onClick={() => advanceTo('test-cases')}>
              That makes sense <span aria-hidden="true">→</span>
            </button>
          </>
        )
      case 'test-cases':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">02 · TEST YOUR UNDERSTANDING</span>
              <h2>What would happen in each kitchen?</h2>
              <p>Work these out by hand. Enter the dishes you think can be made.</p>
            </div>
            <div className="case-list">
              {testCases.map((testCase, index) => (
                <article className="case-card" key={testCase.title}>
                  <div className="case-title-row">
                    <div className="case-number">{String(index + 1).padStart(2, '0')}</div>
                    <div>
                      <h3>{testCase.title}</h3>
                      <span className="case-kind">{testCase.kind}</span>
                    </div>
                    {checkedCases[index] && (
                      <span className="case-correct" aria-label="Correct">✓</span>
                    )}
                  </div>
                  <div className="case-data">
                    <p><span>On the counter</span>{testCase.supplies}</p>
                    <p><span>Dish requirements</span><code>{testCase.recipes}</code></p>
                  </div>
                  <p className="case-hint">{testCase.hint}</p>
                  <form
                    className="case-answer"
                    onSubmit={(event) => {
                      event.preventDefault()
                      checkCase(index)
                    }}
                  >
                    <label htmlFor={`case-answer-${index}`}>Your expected result</label>
                    <div className="answer-controls">
                      <input
                        id={`case-answer-${index}`}
                        value={caseAnswers[index]}
                        onChange={(event) =>
                          {
                            setCaseAnswers((current) =>
                              current.map((answer, answerIndex) =>
                                answerIndex === index ? event.target.value : answer,
                              ),
                            )
                            setCheckedCases((current) =>
                              current.map((checked, answerIndex) =>
                                answerIndex === index ? false : checked,
                              ),
                            )
                          }
                        }
                        placeholder="e.g. bread, sandwich or nothing"
                      />
                      <button className="button button-small" type="submit">Check</button>
                    </div>
                    {checkedCases[index] === false && (
                      <span className="answer-feedback">Not quite — trace the requirements once more.</span>
                    )}
                    {checkedCases[index] === true && (
                      <span className="answer-feedback answer-correct">That’s right. Nice trace.</span>
                    )}
                  </form>
                </article>
              ))}
            </div>
            <button
              className="button button-primary"
              disabled={!allCasesCorrect}
              onClick={() => advanceTo('hand-trace')}
            >
              {allCasesCorrect ? 'All set — trace a case' : 'Check all three cases to continue'}
              <span aria-hidden="true">→</span>
            </button>
          </>
        )
      case 'hand-trace': {
        const lastStep = traceSteps[traceStep - 1]
        const nextStep = traceSteps[traceStep]
        const queue = lastStep?.queue ?? ['yeast', 'flour', 'meat']
        const breadCount = lastStep?.bread ?? 2
        const sandwichCount = lastStep?.sandwich ?? 2

        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">03 · FOLLOW THE INGREDIENTS</span>
              <h2>Trace the chain, one step at a time</h2>
              <p>Start with the supplies. What changes each time one is used?</p>
            </div>
            <div className="trace-board">
              <div className="trace-topline">
                <div><span className="trace-dot" /> Chain dependency · Case 1</div>
                <button className="text-button" onClick={() => setTraceStep(0)}>Reset trace</button>
              </div>
              <div className="trace-columns">
                <div className="trace-column">
                  <span className="eyebrow">NEXT IN LINE</span>
                  <div className="queue-items">
                    {queue.length ? queue.map((item, index) => (
                      <span className={`queue-item ${index === 0 ? 'queue-next' : ''}`} key={item}>
                        {item}{index === 0 && <small>next</small>}
                      </span>
                    )) : <span className="empty-queue">Line is empty</span>}
                  </div>
                </div>
                <div className="trace-column">
                  <span className="eyebrow">STILL WAITING FOR</span>
                  <div className="waiting-row"><span>bread</span><strong>{breadCount}</strong></div>
                  <div className="waiting-row"><span>sandwich</span><strong>{sandwichCount}</strong></div>
                </div>
              </div>
              <div className="trace-action">
                {nextStep ? (
                  <>
                    <p>Take <strong>{nextStep.item}</strong> from the front of the line.</p>
                    <button
                      className="button button-primary"
                      onClick={() => setTraceStep((current) => current + 1)}
                    >
                      Step through <span aria-hidden="true">→</span>
                    </button>
                  </>
                ) : (
                  <>
                    <p className="trace-success">Trace complete. Both dishes made it to the counter.</p>
                    <button className="button button-primary" onClick={() => advanceTo('brute-force')}>
                      Share your first idea <span aria-hidden="true">→</span>
                    </button>
                  </>
                )}
              </div>
              {lastStep && <div className="trace-feedback">{lastStep.note}</div>}
            </div>
          </>
        )
      }
      case 'brute-force':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">04 · START WITH YOUR OWN IDEA</span>
              <h2>How would you solve it first?</h2>
              <p>A straightforward idea is a great place to begin. Don’t optimize yet.</p>
            </div>
            <form
              className="writing-form"
              onSubmit={(event) => {
                event.preventDefault()
                if (approach.trim()) setApproachSubmitted(true)
              }}
            >
              <label htmlFor="approach">Describe your first approach</label>
              <textarea
                id="approach"
                value={approach}
                onChange={(event) => setApproach(event.target.value)}
                placeholder="What would you check first? What would you repeat?"
                rows={5}
              />
              <button className="button button-primary" disabled={!approach.trim()}>
                Get a gentle critique <span aria-hidden="true">→</span>
              </button>
            </form>
            {approachSubmitted && (
              <div className="feedback-card">
                <span className="feedback-label">A question to consider</span>
                <p>
                  Rechecking every dish can find the answer, including when a
                  dish can never be made, but repeated scans grow with the
                  number of recipes and passes. What gets checked again when
                  none of a dish’s ingredients have changed?
                </p>
                <button className="text-button" onClick={() => advanceTo('optimize')}>
                  I’m ready for a nudge <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </>
        )
      case 'optimize':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">05 · A SMALL NUDGE</span>
              <h2>Can you avoid checking every dish?</h2>
              <p>Keep the useful idea. Change only what you follow next.</p>
            </div>
            <div className="hint-card">
              <span className="hint-mark" aria-hidden="true">↗</span>
              <div>
                <span className="feedback-label">Try this direction</span>
                <p>
                  Instead of revisiting every dish, follow the ingredients as
                  they become available. Keep a small count of what each dish is
                  still waiting for.
                </p>
              </div>
            </div>
            <div className="coach-note">
              <span className="note-icon" aria-hidden="true">?</span>
              <p>What should happen when a dish’s waiting count reaches zero?</p>
            </div>
            <button className="button button-primary" onClick={() => advanceTo('pseudocode')}>
              Write my plan in plain English <span aria-hidden="true">→</span>
            </button>
          </>
        )
      case 'pseudocode':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">06 · PLAN BEFORE CODE</span>
              <h2>Explain your steps, not your syntax</h2>
              <p>Write a language-independent plan. I’ll point out bottlenecks, not rewrite it.</p>
            </div>
            <form className="writing-form" onSubmit={validatePlan}>
              <label htmlFor="plan">Your pseudocode plan</label>
              <textarea
                id="plan"
                value={plan}
                onChange={(event) => {
                  setPlan(event.target.value)
                  setPlanFeedback('')
                  setPlanValidated(false)
                }}
                placeholder={'For each recipe, count what it is waiting for...\nPut the available supplies in a queue...\nWhen a count reaches zero, add that dish to the queue...'}
                rows={8}
              />
              <button className="button button-primary" disabled={!plan.trim()}>
                Validate my plan <span aria-hidden="true">→</span>
              </button>
            </form>
            {planFeedback && (
              <div className={`feedback-card ${planValidated ? 'feedback-success' : ''}`}>
                <span className="feedback-label">{planValidated ? 'Key ideas found' : 'One thing to check'}</span>
                <p>{planFeedback}</p>
                {planValidated && (
                  <button className="text-button" onClick={() => advanceTo('code')}>
                    Open the code drawer <span aria-hidden="true">→</span>
                  </button>
                )}
              </div>
            )}
          </>
        )
      case 'code':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">07 · YOUR PLAN, IN CODE</span>
              <h2>Choose a language</h2>
              <p>The code drawer unlocks after your plan is validated.</p>
            </div>
            {!planValidated ? (
              <div className="locked-card">Validate your plan first to unlock the code drawer.</div>
            ) : (
              <div className="code-card">
                <div className="code-toolbar">
                  <div className="language-tabs" role="group" aria-label="Programming language">
                    {(['Python', 'Java', 'Go'] as const).map((item) => (
                      <button
                        className={language === item ? 'language-tab active' : 'language-tab'}
                        key={item}
                        onClick={() => {
                          setLanguage(item)
                          setCopyStatus('')
                        }}
                        aria-pressed={language === item}
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  <button className="copy-button" onClick={copyCode}>Copy</button>
                </div>
                <pre><code>{codeExamples[language]}</code></pre>
                {copyStatus && <p className="copy-status" role="status">{copyStatus}</p>}
                <button className="button button-primary" onClick={revealPattern}>
                  I’m ready to reveal the pattern <span aria-hidden="true">→</span>
                </button>
              </div>
            )}
          </>
        )
      case 'reveal':
        return (
          <>
            <div className="section-heading">
              <span className="eyebrow">08 · CONNECT THE DOTS</span>
              <h2>The pattern behind your plan</h2>
              <p>You reasoned it out first. Here’s the name for the idea you used.</p>
            </div>
            <div className="pattern-card">
              <span className="feedback-label">The formal pattern</span>
              <h3>Topological sort <span>(Kahn’s algorithm)</span></h3>
              <p>
                Think of each ingredient or dish as a node. A dish can be made
                only after all the things it depends on are available. Its
                waiting count is the number of unfinished prerequisites.
              </p>
            </div>
            <div className="transfer-grid">
              <article><span>01</span><h3>Build systems</h3><p>Run each build step only after its dependencies finish.</p></article>
              <article><span>02</span><h3>Package managers</h3><p>Install packages in an order that respects their dependencies.</p></article>
              <article><span>03</span><h3>Spreadsheets</h3><p>Evaluate formulas after the cells they reference are ready.</p></article>
            </div>
            <div className="coach-note">
              <span className="note-icon" aria-hidden="true">✦</span>
              <p>Recognition cue: when one task has to happen before another, look for dependencies.</p>
            </div>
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
          {stages.map((item, index) => {
            const isCurrent = activeStage === item.id
            const isComplete = index < furthestStage || (revealed && index < 7)
            const isLocked = index > furthestStage && !revealed
            return (
              <button
                className={`stage-link${isCurrent ? ' current' : ''}${isComplete ? ' complete' : ''}`}
                disabled={isLocked}
                key={item.id}
                onClick={() => goToStage(item.id)}
                aria-label={`${item.number} ${item.label}`}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <span className="stage-marker">{isComplete ? '✓' : item.number}</span>
                <span>{item.label}</span>
                {isLocked && <span className="lock-mark" aria-hidden="true">·</span>}
              </button>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="progress-label"><span>YOUR PROGRESS</span><span>{Math.min(furthestStage + 1, 8)} / 8</span></div>
          <div className="progress-track"><span style={{ width: `${((furthestStage + 1) / 8) * 100}%` }} /></div>
          <div className="session-card">
            <span className="session-icon" aria-hidden="true">✳</span>
            <p>Small steps.<br /><strong>Real understanding.</strong></p>
          </div>
          <span className="sidebar-version">LOCAL PRACTICE SESSION</span>
        </div>
      </aside>

      <div className={`main-area${isSidebarCollapsed ? ' sidebar-collapsed' : ''}`}>
        <header className="topbar">
          <div className="breadcrumb"><span>Practice</span><span aria-hidden="true">/</span><strong>Recipe dependencies</strong></div>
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
            <button className="key-settings-button" onClick={openKeyDialog}>
              {apiKey ? 'Change key' : 'Add key'}
            </button>
            <button className="reveal-button" onClick={revealPattern}>
              <span aria-hidden="true">✦</span> Reveal pattern
            </button>
            <div className="avatar" aria-label="Learner profile">L</div>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <span className="eyebrow">YOUR PRACTICE SESSION</span>
              <h1>Find all possible recipes</h1>
              <p>Learn the reasoning. The answer can wait.</p>
            </div>
            <div className="problem-meta"><span>DATA STRUCTURES</span><span>·</span><span>15–20 MIN</span></div>
          </div>

          <div className="workspace">
            <section className="learning-panel" aria-label="Learning activity">
              <div className="problem-card">
                <div className="problem-card-heading">
                  <div className="problem-icon" aria-hidden="true">⌘</div>
                  <div><span className="eyebrow">THE PROBLEM</span><h2>Find all possible recipes</h2></div>
                  <span className="source-tag">Practice prompt</span>
                </div>
                <p>{problemStatement}</p>
                <div className="problem-tags"><span>Recipes</span><span>Ingredients</span><span>Supplies</span></div>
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
                <p><strong>Answer key locked</strong><br />Code unlocks after your plan. The pattern stays hidden until reveal.</p>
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
                <button disabled={isSending} onClick={() => setDraft('Can I get a small hint?')}>Give me a hint</button>
                <button disabled={isSending} onClick={() => setDraft('Am I on the right track?')}>Check my thinking</button>
              </div>
              {chatError && (
                <div className="chat-error" role="alert">
                  <span>{chatError}</span>
                  <button onClick={openKeyDialog}>Check API key</button>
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
            this app’s local server for each request, never saved, and cleared
            when you reload the page.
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
            <button className="key-cancel-button" onClick={() => setKeyDialogOpen(false)}>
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
