import type {
  BruteForceFeedback,
  GeneratedTestCase,
  HandTrace,
  InterviewScorecard,
  Language,
  OptimizeFeedback,
  OptimizeNudge,
  PatternReveal,
  PlanFeedback,
  ProblemSummary,
} from '../types'

type ExportSessionData = {
  problem: string
  summary: ProblemSummary | null
  testCases: GeneratedTestCase[]
  handTrace: HandTrace | null
  traceNotes: string
  approach: string
  bruteForceFeedback: BruteForceFeedback | null
  hints: OptimizeNudge[]
  optimization: string
  optimizeFeedback: OptimizeFeedback | null
  plan: string
  planFeedback: PlanFeedback | null
  language: Language
  code: string
  patternReveal: PatternReveal | null
  scorecard: InterviewScorecard | null
}

function languageFence(language: Language) {
  switch (language) {
    case 'Python':
      return 'python'
    case 'Java':
      return 'java'
    case 'Go':
      return 'go'
    case 'JavaScript':
      return 'javascript'
    case 'TypeScript':
      return 'typescript'
    case 'C++':
      return 'cpp'
  }
}

function makeSlug(text: string) {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
  return cleaned || 'stepwise-study-notes'
}

export function buildStudyNotesMarkdown(data: ExportSessionData) {
  const sections: string[] = [
    `# ${data.patternReveal?.patternName ? `${data.patternReveal.patternName} — ` : ''}Stepwise Study Notes`,
    '',
    `_Exported ${new Date().toLocaleDateString()}_`,
  ]

  if (data.problem.trim()) {
    sections.push('', '## 01. Problem Statement', '', data.problem.trim())
  }

  if (data.summary) {
    sections.push('', '### Plain-Language Summary', '', data.summary.summary)
    if (data.summary.inputs) sections.push('', `- **Inputs:** ${data.summary.inputs}`)
    if (data.summary.goal) sections.push(`- **Goal:** ${data.summary.goal}`)
    if (data.summary.keyRules.length > 0) {
      sections.push('', '**Key rules:**')
      for (const rule of data.summary.keyRules) {
        sections.push(`- ${rule}`)
      }
    }
  }

  if (data.testCases.length > 0) {
    sections.push('', '## 02. Test Cases')
    data.testCases.forEach((testCase, index) => {
      sections.push(
        '',
        `### ${index + 1}. ${testCase.title} (${testCase.kind})`,
        `- **Input:** \`${testCase.input.replace(/\n/g, ' ')}\``,
        `- **Expected:** \`${testCase.expected}\``,
      )
      if (testCase.hint) sections.push(`- **Note:** ${testCase.hint}`)
    })
  }

  if (data.handTrace) {
    sections.push('', `## 03. Hand Trace — ${data.handTrace.title}`)
    if (data.handTrace.summary) sections.push('', data.handTrace.summary)
    const headers = ['#', 'Action', ...data.handTrace.columns, 'Why']
    sections.push(
      '',
      `| ${headers.join(' | ')} |`,
      `| ${headers.map(() => '---').join(' | ')} |`,
      ...data.handTrace.rows.map((row, idx) => {
        const values = [String(idx + 1), row.action, ...row.cells, row.note].map((cell) =>
          cell.replace(/\|/g, '\\|').replace(/\n/g, ' '),
        )
        return `| ${values.join(' | ')} |`
      }),
    )
  }

  if (data.traceNotes.trim()) {
    sections.push('', '**Trace notes:**', '', data.traceNotes.trim())
  }

  if (data.approach.trim()) {
    sections.push('', '## 04. First Approach', '', data.approach.trim())
    if (data.bruteForceFeedback) {
      sections.push(
        '',
        `- **Time:** ${data.bruteForceFeedback.timeComplexity} | **Space:** ${data.bruteForceFeedback.spaceComplexity}`,
        `- **Feedback:** ${data.bruteForceFeedback.feedback}`,
      )
      if (data.bruteForceFeedback.bottleneck) {
        sections.push(`- **Bottleneck:** ${data.bruteForceFeedback.bottleneck}`)
      }
    }
  }

  if (data.hints.length > 0 || data.optimization.trim()) {
    sections.push('', '## 05. Optimization')
    if (data.hints.length > 0) {
      sections.push('', `**Hints used:** ${data.hints.length} / 3`)
      for (const hint of data.hints) {
        sections.push(`- **Level ${hint.level} (${hint.label}):** ${hint.hint}`)
      }
    }
    if (data.optimization.trim()) {
      sections.push('', data.optimization.trim())
    }
    if (data.optimizeFeedback) {
      sections.push(
        '',
        `- **Time:** ${data.optimizeFeedback.timeComplexity} | **Space:** ${data.optimizeFeedback.spaceComplexity}`,
        `- **Feedback:** ${data.optimizeFeedback.feedback}`,
      )
    }
  }

  if (data.plan.trim()) {
    sections.push('', '## 06. Plan / Pseudocode', '', '```text', data.plan.trim(), '```')
    if (data.planFeedback) {
      sections.push('', `**Feedback:** ${data.planFeedback.feedback}`)
    }
  }

  if (data.code.trim()) {
    sections.push(
      '',
      `## 07. Code (${data.language})`,
      '',
      `\`\`\`${languageFence(data.language)}`,
      data.code.trimEnd(),
      '```',
    )
  }

  if (data.patternReveal) {
    sections.push(
      '',
      '## 08. Pattern Reveal',
      '',
      `**${data.patternReveal.patternName}** (${data.patternReveal.category})`,
      '',
      data.patternReveal.summary,
      '',
      `- **Optimal Time:** ${data.patternReveal.timeComplexity}`,
      `- **Optimal Space:** ${data.patternReveal.spaceComplexity}`,
    )
    if (data.patternReveal.connectionToReasoning) {
      sections.push(`- **Connection to your reasoning:** ${data.patternReveal.connectionToReasoning}`)
    }
    if (data.patternReveal.recognitionCue) {
      sections.push(`- **Recognition cue:** ${data.patternReveal.recognitionCue}`)
    }
    if (data.patternReveal.realWorldExamples.length > 0) {
      sections.push('', '**Real-world examples:**')
      for (const ex of data.patternReveal.realWorldExamples) {
        sections.push(`- **${ex.title}:** ${ex.description}`)
      }
    }
  }

  if (data.scorecard) {
    sections.push(
      '',
      '## Mock Interview Scorecard',
      '',
      `**Overall:** ${data.scorecard.overallScore} / 100 — ${data.scorecard.summary}`,
      '',
      ...data.scorecard.categories.map((cat) => `- **${cat.name}:** ${cat.score}/5 — ${cat.note}`),
    )
  }

  return `${sections.join('\n')}\n`
}

export function downloadStudyNotesMarkdown(data: ExportSessionData) {
  const markdown = buildStudyNotesMarkdown(data)
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  const filename = `${makeSlug(data.patternReveal?.patternName || data.problem)}.md`
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
