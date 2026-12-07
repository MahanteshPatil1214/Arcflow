import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DragEvent } from 'react'
import type { SymbolSet } from './catalog'
import { SYMBOL_MIME, startSymbolDrag } from './catalog'
import SymbolSidebar from './SymbolSidebar'

const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24"/></svg>'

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
  it('lists symbols grouped by category', () => {
    render(<SymbolSidebar sets={sets} />)

    expect(screen.getByLabelText('Symbol library')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Flowchart' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Cloud' })).toBeTruthy()
    expect(screen.getByText('Process')).toBeTruthy()
    expect(screen.getByText('Decision')).toBeTruthy()
    expect(screen.getByText('S3 Bucket')).toBeTruthy()
  })

  it('filters by name, tag or category as you type', () => {
    render(<SymbolSidebar sets={sets} />)
    const search = screen.getByLabelText('Search symbols')

    fireEvent.change(search, { target: { value: 'branch' } }) // a tag of "Decision"
    expect(screen.getByText('Decision')).toBeTruthy()
    expect(screen.queryByText('Process')).toBeNull()
    expect(screen.queryByText('S3 Bucket')).toBeNull()

    fireEvent.change(search, { target: { value: 'cloud' } }) // the category itself
    expect(screen.getByText('S3 Bucket')).toBeTruthy()

    fireEvent.change(search, { target: { value: 'nothing here' } })
    expect(screen.getByText('No symbols match')).toBeTruthy()

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByText('Process')).toBeTruthy()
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
})
