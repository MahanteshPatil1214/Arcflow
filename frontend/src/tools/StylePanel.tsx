import type { Element, Style } from '../engine/types'
import { isHexColor } from './style'

/** Font stacks offered in the font-family select. */
const FONT_CHOICES = [
  'system-ui, sans-serif',
  'Georgia, serif',
  "'Courier New', monospace",
  "'Segoe UI', sans-serif",
]

interface StylePanelProps {
  /** Currently selected elements; the panel hides itself when empty. */
  elements: Element[]
  /** Apply a style patch to every selected element. */
  onPatch: (patch: Partial<Style>) => void
}

/** Does anything in the selection display text (content or a label)? */
function anyShowsText(elements: Element[]): boolean {
  return elements.some(
    (element) => element.type === 'text' || (element.text !== undefined && element.text !== ''),
  )
}

/**
 * Parse a `<input type="number">` change: jsdom sanitises non-numeric
 * input to `''`, and `Number('')` would silently become 0.
 */
function parseNumberInput(raw: string): number | null {
  if (raw.trim() === '') return null
  const value = Number(raw)
  return Number.isFinite(value) ? value : null
}

/**
 * Floating style editor for the current selection: stroke, fill, width,
 * font (when text is visible) and opacity. Values come from the first
 * selected element; every change patches the whole selection.
 */
export default function StylePanel({ elements, onPatch }: StylePanelProps) {
  if (elements.length === 0) return null

  const style = elements[0].style
  const stroke = isHexColor(style.stroke) ? style.stroke : '#000000'
  const fillNone = style.fill === '' || style.fill === 'none'
  const fill = isHexColor(style.fill) ? style.fill : '#ffffff'

  return (
    <div className="style-panel" role="group" aria-label="Style">
      <label className="style-row">
        <span>Stroke</span>
        <input
          type="color"
          aria-label="Stroke"
          value={stroke}
          onChange={(event) => onPatch({ stroke: event.target.value })}
        />
      </label>

      <label className="style-row">
        <span>Fill</span>
        <span className="style-fill">
          <input
            type="color"
            aria-label="Fill"
            value={fill}
            disabled={fillNone}
            onChange={(event) => onPatch({ fill: event.target.value })}
          />
          <input
            type="checkbox"
            aria-label="No fill"
            checked={fillNone}
            onChange={(event) => onPatch({ fill: event.target.checked ? 'none' : '#ffffff' })}
          />
        </span>
      </label>

      <label className="style-row">
        <span>Width</span>
        <input
          type="number"
          aria-label="Stroke width"
          min={0}
          max={40}
          value={style.strokeWidth}
          onChange={(event) => {
            const width = parseNumberInput(event.target.value)
            if (width !== null) onPatch({ strokeWidth: width })
          }}
        />
      </label>

      {anyShowsText(elements) && (
        <>
          <label className="style-row">
            <span>Font</span>
            <select
              aria-label="Font family"
              value={
                FONT_CHOICES.includes(style.fontFamily)
                  ? style.fontFamily
                  : FONT_CHOICES[0]
              }
              onChange={(event) => onPatch({ fontFamily: event.target.value })}
            >
              {FONT_CHOICES.map((family) => (
                <option key={family} value={family}>
                  {family}
                </option>
              ))}
            </select>
          </label>

          <label className="style-row">
            <span>Size</span>
            <input
              type="number"
              aria-label="Font size"
              min={6}
              max={200}
              value={style.fontSize}
              onChange={(event) => {
                const size = parseNumberInput(event.target.value)
                if (size !== null && size > 0) onPatch({ fontSize: size })
              }}
            />
          </label>
        </>
      )}

      <label className="style-row">
        <span>Opacity</span>
        <input
          type="range"
          aria-label="Opacity"
          min={0}
          max={100}
          value={Math.round(style.opacity * 100)}
          onChange={(event) => onPatch({ opacity: Number(event.target.value) / 100 })}
        />
      </label>
    </div>
  )
}
