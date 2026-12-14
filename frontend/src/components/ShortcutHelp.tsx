/**
 * Shortcut help dialog (Phase 8.2).
 *
 * Lists the keyboard shortcuts available in the editor. Opened from the
 * editor header or by pressing `?` while the editor has focus.
 */

export default function ShortcutHelp({ open, onClose }: { open: boolean; onClose: () => void }) {
  const shortcuts = [
    ['Select / pan / draw', 'V · H · R · O · D · L · A · F · T'],
    ['Undo / redo', 'Ctrl+Z · Ctrl+Y (or Shift+Ctrl+Z)'],
    ['Copy / paste / duplicate', 'Ctrl+C · Ctrl+V · Ctrl+D'],
    ['Delete selection', 'Delete · Backspace'],
    ['Group / ungroup', 'Ctrl+G · Ctrl+Shift+G'],
    ['Z-order (front / back)', 'Ctrl+] · Ctrl+[ (Shift: front / back)'],
    ['Snap to grid', "Ctrl+'"],
    ['Clear selection', 'Escape'],
    ['Open shortcut help', '?'],
  ]

  if (!open) return null

  return (
    <div className="shortcut-help-overlay" onClick={onClose}>
      <div className="shortcut-help" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="shortcut-help-close" onClick={onClose}>
          ×
        </button>
        <h2>Keyboard shortcuts</h2>
        <table>
          <thead>
            <tr>
              <th>Action</th>
              <th>Keys</th>
            </tr>
          </thead>
          <tbody>
            {shortcuts.map(([action, keys]) => (
              <tr key={action}>
                <td>{action}</td>
                <td>{keys}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="shortcut-help-hint">
          Press <kbd>?</kbd> or click outside to close.
        </p>
      </div>
    </div>
  )
}
