import { useRef, useState, type KeyboardEvent, type UIEvent } from 'react'
import { languages, type Language } from '../types'

type CodeEditorProps = {
  code: string
  language: Language
  onChange: (value: string) => void
  onLanguageChange: (language: Language) => void
  onPopOut?: () => void
  onDock?: () => void
  isFloating?: boolean
  onAskTutor?: () => void
}

function getIndentUnit(language: Language) {
  return language === 'JavaScript' || language === 'TypeScript' ? '  ' : '    '
}

export function CodeEditor({
  code,
  language,
  onChange,
  onLanguageChange,
  onPopOut,
  onDock,
  isFloating = false,
  onAskTutor,
}: CodeEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const gutterRef = useRef<HTMLDivElement | null>(null)
  const [copyStatus, setCopyStatus] = useState('')

  const lines = code.split('\n')
  const lineCount = Math.max(1, lines.length)
  const indentUnit = getIndentUnit(language)

  function applySelection(nextValue: string, start: number, end: number) {
    onChange(nextValue)
    requestAnimationFrame(() => {
      const target = textareaRef.current
      if (!target) return
      target.focus()
      target.setSelectionRange(start, end)
    })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    const textarea = event.currentTarget
    const { selectionStart, selectionEnd, value } = textarea

    if (event.key === 'Tab') {
      event.preventDefault()

      if (selectionStart === selectionEnd && !event.shiftKey) {
        const nextValue = value.slice(0, selectionStart) + indentUnit + value.slice(selectionEnd)
        applySelection(nextValue, selectionStart + indentUnit.length, selectionStart + indentUnit.length)
        return
      }

      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
      const lineEndIndex = value.indexOf('\n', selectionEnd)
      const blockEnd = lineEndIndex === -1 ? value.length : lineEndIndex
      const selectedBlock = value.slice(lineStart, blockEnd)
      const blockLines = selectedBlock.split('\n')

      let nextStart = selectionStart
      let nextEnd = selectionEnd

      const updatedLines = blockLines.map((line, index) => {
        if (event.shiftKey) {
          const removable = line.startsWith(indentUnit)
            ? indentUnit.length
            : line.startsWith('\t')
              ? 1
              : (line.match(/^ +/)?.[0].length ?? 0)
          const removeCount = Math.min(removable, indentUnit.length)
          if (index === 0) {
            nextStart = Math.max(lineStart, selectionStart - removeCount)
          }
          nextEnd -= removeCount
          return line.slice(removeCount)
        }
        if (index === 0) {
          nextStart = selectionStart + indentUnit.length
        }
        nextEnd += indentUnit.length
        return indentUnit + line
      })

      const nextValue = value.slice(0, lineStart) + updatedLines.join('\n') + value.slice(blockEnd)
      applySelection(nextValue, nextStart, Math.max(nextStart, nextEnd))
      return
    }

    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
      const currentLine = value.slice(lineStart, selectionStart)
      const leadingSpaces = currentLine.match(/^[ \t]*/)?.[0] ?? ''
      const trimmedEnd = currentLine.trimEnd()
      const opensBlock =
        trimmedEnd.endsWith('{') || trimmedEnd.endsWith(':') || trimmedEnd.endsWith('(')
      const nextIndent = opensBlock ? leadingSpaces + indentUnit : leadingSpaces

      if (nextIndent.length > 0) {
        event.preventDefault()
        const insertion = `\n${nextIndent}`
        const nextValue = value.slice(0, selectionStart) + insertion + value.slice(selectionEnd)
        const cursor = selectionStart + insertion.length
        applySelection(nextValue, cursor, cursor)
      }
    }
  }

  function handleScroll(event: UIEvent<HTMLTextAreaElement>) {
    if (gutterRef.current) {
      gutterRef.current.scrollTop = event.currentTarget.scrollTop
    }
  }

  async function copyCode() {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopyStatus('Copied')
      setTimeout(() => setCopyStatus(''), 1800)
    } catch {
      setCopyStatus('Select & copy manually')
    }
  }

  return (
    <div className={`code-editor${isFloating ? ' code-editor-floating' : ''}`}>
      <div className="code-toolbar">
        <div className="language-tabs" role="group" aria-label="Programming language">
          {languages.map((item) => (
            <button
              className={language === item ? 'language-tab active' : 'language-tab'}
              key={item}
              type="button"
              onClick={() => onLanguageChange(item)}
              aria-pressed={language === item}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="code-toolbar-actions">
          <button
            className="code-action-button"
            type="button"
            onClick={copyCode}
            disabled={!code}
          >
            {copyStatus || 'Copy'}
          </button>
          {onPopOut && !isFloating && (
            <button className="code-action-button" type="button" onClick={onPopOut}>
              Pop out ↗
            </button>
          )}
          {onDock && isFloating && (
            <button className="code-action-button" type="button" onClick={onDock}>
              Dock inline
            </button>
          )}
        </div>
      </div>

      <div className="code-editor-body">
        <div className="code-gutter" ref={gutterRef} aria-hidden="true">
          {Array.from({ length: lineCount }, (_, index) => (
            <span key={index}>{index + 1}</span>
          ))}
        </div>
        <textarea
          ref={textareaRef}
          className="code-textarea"
          value={code}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          onScroll={handleScroll}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          wrap="off"
          aria-label={`${language} code editor`}
          placeholder={`Write your ${language} solution here...\n# Use Tab / Shift+Tab to indent, Enter keeps indentation`}
        />
      </div>

      <div className="code-editor-footer">
        <span>{language} · {lineCount} {lineCount === 1 ? 'line' : 'lines'} · Tab to indent ({indentUnit.length} spaces)</span>
        {onAskTutor && (
          <button
            className="code-review-button"
            type="button"
            onClick={onAskTutor}
          >
            Ask tutor to review →
          </button>
        )}
      </div>
    </div>
  )
}
