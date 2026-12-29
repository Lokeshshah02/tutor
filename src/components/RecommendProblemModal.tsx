import type { Difficulty, RecommendedProblem } from '../types'

const difficulties: Difficulty[] = ['Easy', 'Medium', 'Hard']

type RecommendProblemModalProps = {
  open: boolean
  hasCurrentProblem: boolean
  difficulty: Difficulty
  loading: boolean
  error?: string
  problems: RecommendedProblem[]
  onSelectDifficulty: (difficulty: Difficulty) => void
  onGenerate: () => void
  onLoadProblem: (statement: string) => void
  onClose: () => void
}

export function RecommendProblemModal({
  open,
  hasCurrentProblem,
  difficulty,
  loading,
  error,
  problems,
  onSelectDifficulty,
  onGenerate,
  onLoadProblem,
  onClose,
}: RecommendProblemModalProps) {
  if (!open) return null

  return (
    <div className="key-dialog-backdrop scorecard-backdrop" onClick={onClose}>
      <section
        className="key-dialog recommend-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="recommend-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="scorecard-header">
          <div>
            <span className="eyebrow">NEXT CHALLENGE</span>
            <h2 id="recommend-title">Recommend a problem</h2>
            <p className="recommend-subtitle">
              {hasCurrentProblem
                ? 'Find similar or stronger follow-up problems based on your current exercise.'
                : 'Pick a difficulty to discover classic DSA interview problems.'}
            </p>
          </div>
          <button
            className="panel-control"
            type="button"
            onClick={onClose}
            aria-label="Close recommendations"
          >
            ✕
          </button>
        </div>

        <div className="recommend-controls">
          <div className="difficulty-pills" role="group" aria-label="Difficulty level">
            {difficulties.map((level) => (
              <button
                key={level}
                type="button"
                className={`picker-chip diff-${level.toLowerCase()}${difficulty === level ? ' active' : ''}`}
                aria-pressed={difficulty === level}
                onClick={() => onSelectDifficulty(level)}
              >
                {level}
              </button>
            ))}
          </div>
          <button
            className="button button-primary"
            type="button"
            disabled={loading}
            onClick={onGenerate}
          >
            {loading
              ? 'Finding problems…'
              : problems.length > 0
                ? 'Find more'
                : `Find ${difficulty} problems`}
          </button>
        </div>

        {error && !loading && (
          <div className="step-error" role="alert">
            <span>{error}</span>
            <button className="text-button" type="button" onClick={onGenerate}>
              Retry
            </button>
          </div>
        )}

        {loading && (
          <div className="scorecard-loading" role="status">
            Picking {difficulty.toLowerCase()} practice problems…
          </div>
        )}

        {!loading && problems.length > 0 && (
          <div className="recommend-list">
            {problems.map((item, index) => (
              <article className="recommend-card" key={`${item.title}-${index}`}>
                <div className="recommend-card-head">
                  <h3>{item.title}</h3>
                  <span className={`diff-badge diff-${item.difficulty.toLowerCase()}`}>
                    {item.difficulty}
                  </span>
                </div>
                {item.whyRecommended && (
                  <p className="recommend-why">{item.whyRecommended}</p>
                )}
                <p className="recommend-statement">{item.statement}</p>
                <div className="recommend-card-footer">
                  <div className="recommend-tags">
                    {item.tags.map((tag) => (
                      <span key={tag}>{tag}</span>
                    ))}
                  </div>
                  <button
                    className="button button-small"
                    type="button"
                    onClick={() => onLoadProblem(item.statement)}
                  >
                    Load into Step 01 →
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
