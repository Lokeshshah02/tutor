import type { HandTrace, TraceViewMode } from '../types'

type HandTraceContentProps = {
  handTrace: HandTrace
  traceViewMode: TraceViewMode
  traceStep: number
  showAllTraceRows: boolean
  isFloating?: boolean
  onChangeViewMode: (mode: TraceViewMode) => void
  onChangeStep: (step: number) => void
  onToggleShowAll: () => void
  onReset: () => void
  onNextStage?: () => void
  onPopOut?: () => void
  onDock?: () => void
}

export function HandTraceContent({
  handTrace,
  traceViewMode,
  traceStep,
  showAllTraceRows,
  isFloating = false,
  onChangeViewMode,
  onChangeStep,
  onToggleShowAll,
  onReset,
  onNextStage,
  onPopOut,
  onDock,
}: HandTraceContentProps) {
  const visibleRows = showAllTraceRows
    ? handTrace.rows
    : handTrace.rows.slice(0, traceStep + 1)
  const activeRow = handTrace.rows[traceStep]
  const atEnd = traceStep >= handTrace.rows.length - 1

  return (
    <div className={`trace-board${isFloating ? ' trace-board-floating' : ''}`}>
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
              onClick={() => onChangeViewMode('table')}
            >
              Table
            </button>
            <button
              className={`view-toggle-btn${traceViewMode === 'flow' ? ' active' : ''}`}
              type="button"
              aria-pressed={traceViewMode === 'flow'}
              onClick={() => onChangeViewMode('flow')}
            >
              Flow cards
            </button>
          </div>
          <button
            className="text-button"
            type="button"
            onClick={onToggleShowAll}
          >
            {showAllTraceRows ? 'Step mode' : 'Show all'}
          </button>
          <button
            className="text-button"
            type="button"
            onClick={onReset}
          >
            Reset
          </button>
          {onPopOut && !isFloating && (
            <button className="text-button" type="button" onClick={onPopOut}>
              Pop out ↗
            </button>
          )}
          {onDock && isFloating && (
            <button className="text-button" type="button" onClick={onDock}>
              Dock
            </button>
          )}
        </div>
      </div>

      {handTrace.summary && <p className="trace-summary">{handTrace.summary}</p>}

      <div className="trace-scroll-region">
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
                      onClick={() => onChangeStep(index)}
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
                    onClick={() => onChangeStep(index)}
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
      </div>

      <div className="trace-action">
        <div className="trace-step-controls">
          <button
            className="button button-small"
            type="button"
            disabled={showAllTraceRows || traceStep === 0}
            onClick={() => onChangeStep(Math.max(0, traceStep - 1))}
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
              onClick={() => onChangeStep(Math.min(handTrace.rows.length - 1, traceStep + 1))}
            >
              Next step <span aria-hidden="true">→</span>
            </button>
          ) : onNextStage ? (
            <button
              className="button button-primary"
              type="button"
              onClick={onNextStage}
            >
              Try a first approach <span aria-hidden="true">→</span>
            </button>
          ) : null}
        </div>
      </div>

      {activeRow && !showAllTraceRows && (
        <div className="trace-feedback">
          <strong>Step {traceStep + 1}:</strong> {activeRow.note}
        </div>
      )}
    </div>
  )
}
