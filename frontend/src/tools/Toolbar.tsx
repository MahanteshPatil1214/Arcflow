import type { ToolId } from './state'

interface ToolbarEntry {
  tool: ToolId
  label: string
  /** Single-key shortcut shown as a hint. */
  hint: string
}

/** Toolbar contents in display order; `hint` must match `TOOL_HOTKEYS`. */
const TOOLBAR_ENTRIES: ToolbarEntry[] = [
  { tool: 'select', label: 'Select', hint: 'V' },
  { tool: 'pan', label: 'Pan', hint: 'H' },
  { tool: 'rectangle', label: 'Rect', hint: 'R' },
  { tool: 'ellipse', label: 'Ellipse', hint: 'O' },
  { tool: 'diamond', label: 'Diamond', hint: 'D' },
  { tool: 'line', label: 'Line', hint: 'L' },
  { tool: 'arrow', label: 'Arrow', hint: 'A' },
  { tool: 'freehand', label: 'Draw', hint: 'F' },
  { tool: 'text', label: 'Text', hint: 'T' },
]

interface ToolbarProps {
  /** Currently active tool (highlighted). */
  active: ToolId
  /** Called when a tool button is clicked. */
  onSelect: (tool: ToolId) => void
}

/** Floating toolbar for switching tools with the mouse (hotkeys: see `hint`). */
export default function Toolbar({ active, onSelect }: ToolbarProps) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Tools">
      {TOOLBAR_ENTRIES.map(({ tool, label, hint }) => (
        <button
          key={tool}
          type="button"
          className={`toolbar-button${tool === active ? ' active' : ''}`}
          aria-pressed={tool === active}
          title={`${label} (${hint})`}
          onClick={() => onSelect(tool)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
