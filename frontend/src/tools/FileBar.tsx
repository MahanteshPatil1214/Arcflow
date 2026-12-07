import { useRef, useState, type ChangeEvent } from 'react'
import type { Element } from '../engine/types'
import {
  downloadBlob,
  downloadDataURL,
  exportJSON,
  exportPNG,
  exportSVG,
  importJSON,
} from './export'

interface FileBarProps {
  /** Current document contents to export. */
  elements: readonly Element[]
  /** Replace the whole document with parsed JSON from an import. */
  onImport: (elements: Element[]) => void
}

/** Turn an unknown failure into a user-facing message. */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unexpected error'
}

/**
 * Top-left file bar: export the document as PNG, SVG or JSON, and
 * import a previously exported JSON file (which replaces the scene).
 */
export default function FileBar({ elements, onImport }: FileBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  /** Run a download action, surfacing failures (e.g. no canvas context). */
  const runExport = (action: () => void) => {
    try {
      action()
      setError(null)
    } catch (err) {
      setError(errorMessage(err))
    }
  }

  const exportAsJSON = () =>
    runExport(() => {
      const blob = new Blob([exportJSON(elements)], { type: 'application/json' })
      downloadBlob('scene.json', blob)
    })

  const exportAsSVG = () =>
    runExport(() => {
      const blob = new Blob([exportSVG(elements)], { type: 'image/svg+xml' })
      downloadBlob('scene.svg', blob)
    })

  const exportAsPNG = () =>
    runExport(() => {
      downloadDataURL('scene.png', exportPNG(elements))
    })

  /** Parse a chosen file, then hand the elements to the document owner. */
  const importFile = (file: File) => {
    const reader = new FileReader()
    reader.onload = () => {
      try {
        onImport(importJSON(String(reader.result ?? '')))
        setError(null)
      } catch (err) {
        setError(errorMessage(err))
      }
    }
    reader.onerror = () => setError('Import failed: the file could not be read')
    reader.readAsText(file)
  }

  const onFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target
    const file = input.files?.[0]
    // Allow re-importing the same file later.
    input.value = ''
    if (file) importFile(file)
  }

  return (
    <div className="file-bar" role="group" aria-label="File">
      <button type="button" className="toolbar-button" onClick={exportAsPNG}>
        Export PNG
      </button>
      <button type="button" className="toolbar-button" onClick={exportAsSVG}>
        Export SVG
      </button>
      <button type="button" className="toolbar-button" onClick={exportAsJSON}>
        Export JSON
      </button>
      <button
        type="button"
        className="toolbar-button"
        onClick={() => fileInputRef.current?.click()}
      >
        Import JSON
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        data-testid="import-input"
        hidden
        onChange={onFileChange}
      />
      {error && (
        <span className="file-error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
