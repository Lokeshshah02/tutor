import type { ReactNode } from 'react'
import { resizeHandles, type useFloatingPanel } from '../hooks/useFloatingPanel'

type FloatingPanelProps = {
  controller: ReturnType<typeof useFloatingPanel>
  className: string
  ariaLabel: string
  panelName: string
  icon: string
  title: string
  subtitle: ReactNode
  headerActions?: ReactNode
  launcherLabel: string
  launcherBadge?: ReactNode
  launcherClassName?: string
  children: ReactNode
}

export function FloatingPanel({
  controller,
  className,
  ariaLabel,
  panelName,
  icon,
  title,
  subtitle,
  headerActions,
  launcherLabel,
  launcherBadge,
  launcherClassName,
  children,
}: FloatingPanelProps) {
  const {
    panelRef,
    panelStyle,
    positionStyle,
    isExpanded,
    isMinimized,
    resetKey,
    toggleExpand,
    minimize,
    restore,
    reset,
    dragHandlers,
    resizeHandlers,
  } = controller

  return (
    <>
      <aside
        key={resetKey}
        ref={panelRef}
        className={`floating-panel ${className}${isExpanded ? ' expanded' : ''}${isMinimized ? ' minimized' : ''}`}
        style={panelStyle}
        aria-label={ariaLabel}
        aria-hidden={isMinimized}
        inert={isMinimized}
      >
        <div className="floating-panel-header" {...dragHandlers}>
          <span className="drag-grip" aria-hidden="true" />
          <div className="floating-panel-avatar" aria-hidden="true">{icon}</div>
          <div className="floating-panel-title">
            <h2>{title}</h2>
            <span>{subtitle}</span>
          </div>
          <div className="floating-panel-controls">
            {headerActions}
            <button
              className="panel-control"
              type="button"
              onClick={toggleExpand}
              aria-label={isExpanded ? `Restore ${panelName} size` : `Expand ${panelName}`}
              title={isExpanded ? 'Restore size' : 'Expand'}
            >
              {isExpanded ? '▢' : '□'}
            </button>
            <button
              className="panel-control"
              type="button"
              onClick={reset}
              aria-label={`Reset ${panelName} size and position`}
              title="Reset size and position"
            >
              ↺
            </button>
            <button
              className="panel-control"
              type="button"
              onClick={minimize}
              aria-label={`Minimize ${panelName}`}
              title="Minimize"
            >
              −
            </button>
          </div>
        </div>
        {children}
        {!isExpanded &&
          resizeHandles.map(({ edge, label }) => (
            <button
              key={edge}
              className={`resize-handle resize-${edge}`}
              type="button"
              aria-label={`Resize ${panelName} from the ${label}`}
              onPointerDown={(event) => resizeHandlers.startResize(edge, event)}
              onPointerMove={resizeHandlers.moveResize}
              onPointerUp={resizeHandlers.stopResize}
              onPointerCancel={resizeHandlers.stopResize}
              onKeyDown={(event) => resizeHandlers.resizeWithKeyboard(edge, event)}
            />
          ))}
      </aside>
      {isMinimized && (
        <button
          className={`floating-launcher${launcherClassName ? ` ${launcherClassName}` : ''}`}
          type="button"
          style={positionStyle}
          onClick={restore}
          aria-label={`Restore ${panelName}`}
        >
          <span className="launcher-mark" aria-hidden="true">{icon}</span>
          {launcherLabel}
          {launcherBadge !== undefined && (
            <span className="launcher-count">{launcherBadge}</span>
          )}
        </button>
      )}
    </>
  )
}
