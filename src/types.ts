export const stages = [
  { id: 'rephrase', label: 'Understand the problem', number: '01' },
  { id: 'test-cases', label: 'Explore test cases', number: '02' },
  { id: 'hand-trace', label: 'Trace it by hand', number: '03' },
  { id: 'brute-force', label: 'Try a first approach', number: '04' },
  { id: 'optimize', label: 'Find a better way', number: '05' },
  { id: 'pseudocode', label: 'Write your plan', number: '06' },
  { id: 'code', label: 'Write the code', number: '07' },
  { id: 'reveal', label: 'Reveal the pattern', number: '08' },
] as const

export const languages = ['Python', 'Java', 'Go', 'JavaScript', 'TypeScript', 'C++'] as const

export type StageId = (typeof stages)[number]['id']
export type Language = (typeof languages)[number]
export type ThemeMode = 'light' | 'dark'
export type TraceViewMode = 'table' | 'flow'
export type Difficulty = 'Easy' | 'Medium' | 'Hard'
export type Message = { role: 'tutor' | 'you'; text: string }

export type ProblemSummary = {
  summary: string
  inputs: string
  goal: string
  keyRules: string[]
}

export type GeneratedTestCase = {
  title: string
  kind: string
  input: string
  expected: string
  hint: string
}

export type HandTrace = {
  title: string
  summary: string
  columns: string[]
  rows: {
    action: string
    cells: string[]
    note: string
  }[]
}

export type BruteForceFeedback = {
  status: 'solid' | 'needs-work' | 'off-track'
  feedback: string
  bottleneck: string
  timeComplexity: string
  spaceComplexity: string
  guidingQuestion: string
}

export type OptimizeNudge = {
  level: 1 | 2 | 3
  label: string
  hint: string
  question: string
}

export type OptimizeFeedback = {
  status: 'improved' | 'needs-work' | 'off-track'
  feedback: string
  remainingGap: string
  timeComplexity: string
  spaceComplexity: string
  guidingQuestion: string
}

export type PlanFeedback = {
  status: 'ready' | 'needs-work'
  feedback: string
  edgeCases: string[]
  guidingQuestion: string
}

export type InterviewScorecard = {
  overallScore: number
  summary: string
  categories: {
    name: string
    score: number
    note: string
  }[]
  strengths: string[]
  nextSteps: string[]
}

export type PatternReveal = {
  patternName: string
  category: string
  summary: string
  connectionToReasoning: string
  timeComplexity: string
  spaceComplexity: string
  recognitionCue: string
  realWorldExamples: {
    title: string
    description: string
  }[]
}

export type RecommendedProblem = {
  title: string
  difficulty: Difficulty
  whyRecommended: string
  statement: string
  tags: string[]
}

export type StepAction =
  | 'summarize'
  | 'test-cases'
  | 'hand-trace'
  | 'validate-brute-force'
  | 'nudge-optimize'
  | 'validate-optimize'
  | 'validate-plan'
  | 'interview-scorecard'
  | 'reveal-pattern'
  | 'recommend-problem'
