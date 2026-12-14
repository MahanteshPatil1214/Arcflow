/**
 * Template gallery dialog (Phase 8.1).
 *
 * Shows the available starter templates. Choosing one creates a new
 * project initialized with the template's scene and opens the editor.
 */

import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createProject } from '../api/projects'
import { errorMessage } from '../auth/errorMessage'
import { TEMPLATES, type Template } from '../templates'

export default function TemplateGallery({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [creating, setCreating] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const startFromTemplate = useCallback(
    async (template: Template) => {
      setError(null)
      setCreating(template.id)
      try {
        const project = await createProject(template.name, template.scene)
        navigate(`/projects/${project.id}`)
      } catch (thrown: unknown) {
        setError(`Could not start from template: ${errorMessage(thrown)}`)
      } finally {
        setCreating(null)
      }
    },
    [navigate],
  )

  if (!open) return null

  return (
    <div className="template-gallery-overlay" onClick={onClose}>
      <div className="template-gallery" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="template-gallery-close" onClick={onClose}>
          ×
        </button>
        <h2>Start from a template</h2>
        <p>
          Pick a starter diagram. The project opens in the editor with the template already on the
          canvas.
        </p>

        {error && (
          <p className="template-gallery-error" role="alert">
            {error}
          </p>
        )}

        <div className="template-list">
          {TEMPLATES.map((template) => (
            <button
              key={template.id}
              type="button"
              className={`template-card${creating === template.id ? ' template-card--busy' : ''}`}
              disabled={creating !== null}
              onClick={() => void startFromTemplate(template)}
            >
              <div className="template-card-preview">
                <span className="template-card-category">{template.category}</span>
              </div>
              <div className="template-card-body">
                <h3 className="template-card-name">{template.name}</h3>
                <p className="template-card-description">{template.description}</p>
              </div>
              <span className="template-card-button">Use template</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
