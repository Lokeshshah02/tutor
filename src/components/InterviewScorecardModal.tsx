import { formatTimer } from '../hooks/useInterviewTimer'
import type { InterviewScorecard } from '../types'

type InterviewScorecardModalProps = {
  open: boolean
  loading: boolean
  error?: string
  scorecard: InterviewScorecard | null
  elapsedSeconds: number
  hintsUsed: number
  onClose: () => void
  onRetry: () => void
}

export function InterviewScorecardModal({
  open,
  loading,
  error,
  scorecard,
  elapsedSeconds,
  hintsUsed,
  onClose,
  onRetry,
}: InterviewScorecardModalProps) {
  if (!open) return null

  return (
    <div className="key-dialog-backdrop scorecard-backdrop" onClick={onClose}>
      <section
        className="key-dialog scorecard-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scorecard-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="scorecard-header">
          <div>
            <span className="eyebrow">MOCK INTERVIEW REVIEW</span>
            <h2 id="scorecard-title">Session scorecard</h2>
          </div>
          <button
            className="panel-control"
            type="button"
            onClick={onClose}
            aria-label="Close scorecard"
          >
            ✕
          </button>
        </div>

        <div className="scorecard-meta-row">
          <span className="meta-chip">Time used: {formatTimer(elapsedSeconds)}</span>
          <span className="meta-chip">Hints used: {hintsUsed} / 3</span>
        </div>

        {loading && (
          <div className="scorecard-loading" role="status">
            Reviewing your approach, edge cases, complexity, and code…
          </div>
        )}

        {error && !loading && (
          <div className="step-error" role="alert">
            <span>{error}</span>
            <button className="text-button" type="button" onClick={onRetry}>
              Retry
            </button>
          </div>
        )}

        {scorecard && !loading && (
          <>
            <div className="scorecard-hero">
              <div className="score-ring">
                <strong>{scorecard.overallScore}</strong>
                <span>/ 100</span>
              </div>
              <p>{scorecard.summary}</p>
            </div>

            <div className="scorecard-categories">
              {scorecard.categories.map((category) => (
                <div className="scorecard-category" key={category.name}>
                  <div className="scorecard-category-head">
                    <span>{category.name}</span>
                    <strong>{category.score} / 5</strong>
                  </div>
                  <div className="score-bar-track">
                    <span style={{ width: `${(category.score / 5) * 100}%` }} />
                  </div>
                  <p>{category.note}</p>
                </div>
              ))}
            </div>

            <div className="scorecard-columns">
              {scorecard.strengths.length > 0 && (
                <div>
                  <span className="eyebrow">STRENGTHS</span>
                  <ul className="summary-rules scorecard-list">
                    {scorecard.strengths.map((item, index) => (
                      <li key={`${index}-${item}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
              {scorecard.nextSteps.length > 0 && (
                <div>
                  <span className="eyebrow">NEXT STEPS</span>
                  <ul className="summary-rules scorecard-list">
                    {scorecard.nextSteps.map((item, index) => (
                      <li key={`${index}-${item}`}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </>
        )}

        <div className="stage-actions scorecard-footer">
          <button className="button button-primary" type="button" onClick={onClose}>
            Back to session
          </button>
          {scorecard && !loading && (
            <button className="text-button" type="button" onClick={onRetry}>
              Re-evaluate
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
