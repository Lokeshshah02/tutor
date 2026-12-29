import {
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type UIEvent,
} from 'react'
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

const keywordsByLanguage: Record<Language, Set<string>> = {
  Python: new Set([
    'def', 'return', 'if', 'elif', 'else', 'for', 'while', 'in', 'not', 'and', 'or',
    'True', 'False', 'None', 'class', 'import', 'from', 'as', 'break', 'continue',
    'pass', 'try', 'except', 'finally', 'with', 'lambda', 'yield', 'is', 'raise',
  ]),
  JavaScript: new Set([
    'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'while', 'do',
    'of', 'in', 'new', 'class', 'import', 'export', 'from', 'true', 'false', 'null',
    'undefined', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'async',
    'await', 'switch', 'case', 'default', 'this',
  ]),
  TypeScript: new Set([
    'function', 'const', 'let', 'var', 'return', 'if', 'else', 'for', 'while', 'do',
    'of', 'in', 'new', 'class', 'import', 'export', 'from', 'true', 'false', 'null',
    'undefined', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'async',
    'await', 'switch', 'case', 'default', 'this', 'type', 'interface', 'readonly', 'as',
  ]),
  Java: new Set([
    'public', 'private', 'protected', 'class', 'static', 'final', 'void', 'int', 'long',
    'double', 'boolean', 'char', 'String', 'return', 'if', 'else', 'for', 'while',
    'do', 'new', 'true', 'false', 'null', 'import', 'package', 'break', 'continue',
    'try', 'catch', 'finally', 'throw', 'throws', 'switch', 'case', 'default', 'this',
  ]),
  Go: new Set([
    'func', 'package', 'import', 'var', 'const', 'type', 'struct', 'interface', 'map',
    'return', 'if', 'else', 'for', 'range', 'switch', 'case', 'default', 'break',
    'continue', 'go', 'defer', 'true', 'false', 'nil', 'make', 'len', 'append', 'int',
    'string', 'bool', 'byte',
  ]),
  'C++': new Set([
    'int', 'long', 'double', 'float', 'bool', 'char', 'void', 'auto', 'const', 'class',
    'struct', 'public', 'private', 'protected', 'return', 'if', 'else', 'for', 'while',
    'do', 'new', 'delete', 'true', 'false', 'nullptr', 'break', 'continue', 'switch',
    'case', 'default', 'using', 'namespace', 'include', 'vector', 'string', 'std',
  ]),
}

const closePairs: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'",
  '`': '`',
}

const closingChars = new Set(Object.values(closePairs))

function getIndentUnit(language: Language) {
  return language === 'JavaScript' || language === 'TypeScript' ? '  ' : '    '
}

function tokenizeCode(code: string, language: Language): ReactNode[] {
  const keywords = keywordsByLanguage[language]
  const commentPattern =
    language === 'Python'
      ? '#[^\\n]*'
      : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/'
  const tokenRegex = new RegExp(
    `(${commentPattern})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\`)|(\\b\\d+(?:\\.\\d+)?\\b)|(\\b[A-Za-z_][A-Za-z0-9_]*\\b)`,
    'g',
  )

  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = tokenRegex.exec(code)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(code.slice(lastIndex, match.index))
    }

    const [full, comment, str, num, word] = match
    if (comment) {
      nodes.push(<span key={match.index} className="tok-comment">{full}</span>)
    } else if (str) {
      nodes.push(<span key={match.index} className="tok-string">{full}</span>)
    } else if (num) {
      nodes.push(<span key={match.index} className="tok-number">{full}</span>)
    } else if (word && keywords.has(word)) {
      nodes.push(<span key={match.index} className="tok-keyword">{full}</span>)
    } else {
      nodes.push(full)
    }
    lastIndex = tokenRegex.lastIndex
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex))
  }
  if (code.endsWith('\n')) {
    nodes.push(' ')
  }
  return nodes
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
  const highlightRef = useRef<HTMLPreElement | null>(null)
  const [copyStatus, setCopyStatus] = useState('')

  const lines = code.split('\n')
  const lineCount = Math.max(1, lines.length)
  const indentUnit = getIndentUnit(language)
  const highlighted = useMemo(() => tokenizeCode(code, language), [code, language])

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

    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && onAskTutor) {
      event.preventDefault()
      onAskTutor()
      return
    }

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

    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      selectionStart === selectionEnd &&
      closingChars.has(event.key) &&
      value[selectionStart] === event.key
    ) {
      event.preventDefault()
      applySelection(value, selectionStart + 1, selectionStart + 1)
      return
    }

    if (
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      event.key in closePairs
    ) {
      const closing = closePairs[event.key]
      const selectedText = value.slice(selectionStart, selectionEnd)
      event.preventDefault()
      const nextValue =
        value.slice(0, selectionStart) + event.key + selectedText + closing + value.slice(selectionEnd)
      const nextStart = selectionStart + 1
      const nextEnd = selectionStart + 1 + selectedText.length
      applySelection(nextValue, nextStart, nextEnd)
      return
    }

    if (
      event.key === 'Backspace' &&
      selectionStart === selectionEnd &&
      selectionStart > 0 &&
      closePairs[value[selectionStart - 1]] === value[selectionStart]
    ) {
      event.preventDefault()
      const nextValue = value.slice(0, selectionStart - 1) + value.slice(selectionStart + 1)
      applySelection(nextValue, selectionStart - 1, selectionStart - 1)
      return
    }

    if (event.key === 'Enter' && !event.metaKey && !event.ctrlKey) {
      const lineStart = value.lastIndexOf('\n', selectionStart - 1) + 1
      const currentLine = value.slice(lineStart, selectionStart)
      const leadingSpaces = currentLine.match(/^[ \t]*/)?.[0] ?? ''
      const trimmedEnd = currentLine.trimEnd()
      const nextChar = value[selectionStart]
      const opensBlock =
        trimmedEnd.endsWith('{') || trimmedEnd.endsWith(':') || trimmedEnd.endsWith('(')
      const betweenBraces = trimmedEnd.endsWith('{') && nextChar === '}'

      if (betweenBraces) {
        event.preventDefault()
        const insertion = `\n${leadingSpaces}${indentUnit}\n${leadingSpaces}`
        const nextValue = value.slice(0, selectionStart) + insertion + value.slice(selectionEnd)
        const cursor = selectionStart + leadingSpaces.length + indentUnit.length + 1
        applySelection(nextValue, cursor, cursor)
        return
      }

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
    const { scrollTop, scrollLeft } = event.currentTarget
    if (gutterRef.current) {
      gutterRef.current.scrollTop = scrollTop
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = scrollTop
      highlightRef.current.scrollLeft = scrollLeft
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
        <div className="code-surface">
          <pre
            ref={highlightRef}
            className="code-highlight"
            aria-hidden="true"
          >
            <code>{highlighted}</code>
          </pre>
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
            placeholder={`Write your ${language} solution here...\n# Tab / Shift+Tab indents · brackets auto-close · Ctrl+Enter reviews`}
          />
        </div>
      </div>

      <div className="code-editor-footer">
        <span>
          {language} · {lineCount} {lineCount === 1 ? 'line' : 'lines'} · Tab ({indentUnit.length}sp) · Ctrl+Enter review
        </span>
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
