import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'

export type CommandItem = {
  id: string
  label: string
  group: string
  shortcut?: string
  action: () => void
}

type CommandPaletteProps = {
  open: boolean
  items: CommandItem[]
  onClose: () => void
}

function CommandPaletteDialog({
  items,
  onClose,
}: {
  items: CommandItem[]
  onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return items
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(normalized) ||
        item.group.toLowerCase().includes(normalized),
    )
  }, [items, query])

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus())
  }, [])

  function runItem(item: CommandItem | undefined) {
    if (!item) return
    onClose()
    item.action()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((current) => (filtered.length ? (current + 1) % filtered.length : 0))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((current) =>
        filtered.length ? (current - 1 + filtered.length) % filtered.length : 0,
      )
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      runItem(filtered[activeIndex])
    }
  }

  return (
    <div className="key-dialog-backdrop command-backdrop" onClick={onClose}>
      <section
        className="key-dialog command-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="command-input-row">
          <span className="command-icon" aria-hidden="true">⌘</span>
          <input
            ref={inputRef}
            className="command-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder="Jump to a step or run an action..."
            aria-label="Search commands"
          />
          <kbd className="command-kbd">Esc</kbd>
        </div>
        <div className="command-list" role="listbox">
          {filtered.length === 0 ? (
            <div className="command-empty">No matching commands.</div>
          ) : (
            filtered.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                className={`command-item${index === activeIndex ? ' active' : ''}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => runItem(item)}
              >
                <span className="command-item-text">
                  <span className="command-group">{item.group}</span>
                  <span>{item.label}</span>
                </span>
                {item.shortcut && <kbd className="command-kbd">{item.shortcut}</kbd>}
              </button>
            ))
          )}
        </div>
      </section>
    </div>
  )
}

export function CommandPalette({ open, items, onClose }: CommandPaletteProps) {
  if (!open) return null
  return <CommandPaletteDialog items={items} onClose={onClose} />
}
