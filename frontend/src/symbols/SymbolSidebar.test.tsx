import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DragEvent } from 'react'
import { fetchSymbols } from '../api/symbols'
import type { SymbolSet } from './catalog'
import { SYMBOL_MIME, startSymbolDrag } from './catalog'
import SymbolSidebar from './SymbolSidebar'

// The sidebar loads its catalog from the API; tests opt in per case.
vi.mock('../api/symbols', () => ({ fetchSymbols: vi.fn() }))

const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>'

const sets: SymbolSet[] = [
  {
    category: 'Flowchart',
    symbols: [
      { id: 'flowchart/process', name: 'Process', category: 'Flowchart', tags: ['step'], svg },
      {
        id: 'flowchart/decision',
        name: 'Decision',
        category: 'Flowchart',
        tags: ['branch', 'if'],
        svg,
      },
    ],
  },
  {
    category: 'Cloud',
    symbols: [{ id: 'aws/s3', name: 'S3 Bucket', category: 'Cloud', tags: ['storage'], svg }],
  },
]

function dragStub() {
  return {
    data: {} as Record<string, string>,
    types: [] as string[],
    effectAllowed: 'uninitialized',
    setData(type: string, value: string) {
      this.data[type] = value
      this.types.push(type)
    },
    getData(type: string) {
      return this.data[type] ?? ''
    },
  }
}

describe('SymbolSidebar', () => {
  beforeEach(() => {
    // Default: the API is unreachable, so the bundled catalog applies.
    vi.mocked(fetchSymbols).mockImplementation(() => Promise.reject(new Error('offline')))
  })

  it('lists symbols grouped by category', () => {
    render(<SymbolSidebar sets={sets} />)

    expect(screen.getByLabelText('Symbol library')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Flowchart' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Cloud' })).toBeTruthy()
    expect(screen.getByText('Process')).toBeTruthy()
    expect(screen.getByText('Decision')).toBeTruthy()
    expect(screen.getByText('S3 Bucket')).toBeTruthy()
    // An explicit catalog never triggers a request.
    expect(fetchSymbols).not.toHaveBeenCalled()
  })

  it('filters by name, tag or category as you type', async () => {
    render(<SymbolSidebar sets={sets} />)
    const search = screen.getByLabelText('Search symbols')

    fireEvent.change(search, { target: { value: 'branch' } }) // a tag of "Decision"
    expect(screen.getByText('Decision')).toBeTruthy()
    expect(screen.queryByText('Process')).toBeNull()
    expect(screen.queryByText('S3 Bucket')).toBeNull()

    fireEvent.change(search, { target: { value: 'cloud' } }) // the category itself
    expect(screen.getByText('S3 Bucket')).toBeTruthy()

    // No catalog hit: the lazy icon search kicks off first ("Loading
    // icons..."), then settles on the empty message.
    fireEvent.change(search, { target: { value: 'nothing here' } })
    expect(await screen.findByText('No symbols match')).toBeTruthy()

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByText('Process')).toBeTruthy()
    expect(screen.queryByText('No symbols match')).toBeNull()
    expect(screen.getByText('S3 Bucket')).toBeTruthy()
  })

  it('starts a drag carrying the symbol id on both payload types', () => {
    render(<SymbolSidebar sets={sets} />)
    const transfer = dragStub()
    const item = screen.getByText('Process').closest('li')
    expect(item?.draggable).toBe(true)

    fireEvent.dragStart(item!, { dataTransfer: transfer })

    expect(transfer.getData(SYMBOL_MIME)).toBe('flowchart/process')
    expect(transfer.getData('text/plain')).toBe('flowchart/process')
  })

  it('exposes a reusable drag-start helper', () => {
    const transfer = dragStub()

    startSymbolDrag({ dataTransfer: transfer } as unknown as DragEvent, sets[0].symbols[0])

    expect(transfer.getData(SYMBOL_MIME)).toBe('flowchart/process')
    expect(transfer.effectAllowed).toBe('copy')
  })

  it('falls back to the registered catalog when no sets are given', () => {
    render(<SymbolSidebar />)
    const basics = screen.getByRole('heading', { name: 'Basics' }).closest('section')

    expect(basics?.textContent).toContain('Card')
    expect(basics?.textContent).toContain('Note')
    // The larger sets are registered alongside it.
    expect(screen.getByRole('heading', { name: 'Flowchart' })).toBeTruthy()
  })

  it('searches the general Lucide icons lazily', async () => {
    render(<SymbolSidebar sets={sets} />)

    fireEvent.change(screen.getByLabelText('Search symbols'), {
      target: { value: 'git branch' },
    })

    // The icon chunk loads on first search, then an Icons section appears.
    const heading = await screen.findByRole('heading', { name: 'Icons' })
    const section = heading.closest('section')
    expect(section?.textContent).toContain('Git Branch')

    // Catalog results are unaffected by the icon hits.
    expect(screen.queryByText('Decision')).toBeNull()
  })

  it('loads the catalog from the API when no sets are given', async () => {
    vi.mocked(fetchSymbols).mockImplementation(() =>
      Promise.resolve([
        {
          category: 'API',
          symbols: [
            {
              id: 'api/thing',
              name: 'Served by the API',
              category: 'API',
              tags: ['remote'],
              svg,
            },
          ],
        },
      ]),
    )

    render(<SymbolSidebar />)

    expect(await screen.findByText('Served by the API')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'API' })).toBeTruthy()
    // The bundled copy is replaced, not merged with.
    expect(screen.queryByRole('heading', { name: 'Basics' })).toBeNull()
  })

  it('keeps the bundled catalog when the API cannot be reached', () => {
    render(<SymbolSidebar />)

    expect(screen.getByRole('heading', { name: 'Basics' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Flowchart' })).toBeTruthy()
    expect(fetchSymbols).toHaveBeenCalledTimes(1)
  })
})
