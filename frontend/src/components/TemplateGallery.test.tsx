import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import TemplateGallery from './TemplateGallery'
import { TEMPLATES } from '../templates'
import { createProject } from '../api/projects'

vi.mock('../api/projects', () => ({
  createProject: vi.fn(),
}))

function renderGallery(open = true) {
  return render(
    <MemoryRouter initialEntries={['/projects']}>
      <TemplateGallery open={open} onClose={vi.fn()} />
    </MemoryRouter>,
  )
}

describe('TemplateGallery', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('renders nothing when closed', () => {
    renderGallery(false)
    expect(screen.queryByText('Start from a template')).not.toBeInTheDocument()
  })

  it('lists all templates with name, description and category', () => {
    renderGallery()

    for (const template of TEMPLATES) {
      expect(screen.getByText(template.name)).toBeInTheDocument()
      expect(screen.getByText(template.description)).toBeInTheDocument()
      expect(screen.getByText(template.category)).toBeInTheDocument()
    }
  })

  it('closes when the close button is clicked', () => {
    const onClose = vi.fn()
    render(
      <MemoryRouter initialEntries={['/projects']}>
        <TemplateGallery open onClose={onClose} />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByText('×'))
    expect(onClose).toHaveBeenCalled()
  })

  it('creates a project from a template', async () => {
    vi.mocked(createProject).mockResolvedValue({
      id: 'p-tpl',
      name: 'Flowchart',
      scene: TEMPLATES[0].scene,
    } as never)

    renderGallery()
    await fireEvent.click(screen.getAllByText('Use template')[0])

    await waitFor(() => expect(createProject).toHaveBeenCalledWith('Flowchart', TEMPLATES[0].scene))
  })

  it('reports an error when project creation fails', async () => {
    vi.mocked(createProject).mockRejectedValue(new Error('boom'))
    renderGallery()

    await fireEvent.click(screen.getAllByText('Use template')[0])

    await waitFor(() =>
      expect(screen.getByText(/Could not start from template/)).toBeInTheDocument(),
    )
    expect(createProject).toHaveBeenCalled()
  })
})
