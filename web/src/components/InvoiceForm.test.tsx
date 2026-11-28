import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Api } from '../api'
import type { Extraction, Invoice } from '../types'
import { InvoiceForm, validate } from './InvoiceForm'

const suppliers = [{ id: 1, name: 'Midlands Extinguisher Supplies Ltd', vatNumber: 'IE1234567T' }]

const extraction: Extraction = {
  source: 'rules',
  fields: {
    supplierId: 1, supplierName: 'Midlands Extinguisher Supplies Ltd', invoiceNumber: 'MES-2041',
    invoiceDate: '2026-11-02', dueDate: '2026-12-02', currency: 'EUR', netAmount: 1000, vatAmount: 230, grossAmount: 1230,
  },
  warnings: [],
}

function setup() {
  const api = {
    extract: vi.fn(async () => extraction),
    create: vi.fn(async (data) => ({ id: 1, ...data, status: 'DRAFT', version: 0, actions: ['SUBMIT'] }) as unknown as Invoice),
  } as unknown as Api
  const onSaved = vi.fn()
  render(<InvoiceForm api={api} suppliers={suppliers} onSaved={onSaved} onCancel={() => {}} />)
  return { api, onSaved }
}

describe('InvoiceForm', () => {
  it('fills fields from the AI suggestion, highlights them, and only saves when the user clicks save', async () => {
    const { api, onSaved } = setup()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Invoice text'), 'Invoice No: MES-2041 ...')
    await user.click(screen.getByRole('button', { name: 'Suggest fields' }))

    const number = await screen.findByDisplayValue('MES-2041')
    expect(number).toHaveClass('ai-filled')
    expect(screen.getByRole('status')).toHaveTextContent('8 field(s) filled')
    expect(api.create).not.toHaveBeenCalled() // never auto-saved

    // editing a suggested field clears its AI highlight
    await user.clear(number)
    await user.type(number, 'MES-2041A')
    expect(number).not.toHaveClass('ai-filled')

    await user.click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: 'MES-2041A', grossAmount: 1230 }))
    expect(onSaved).toHaveBeenCalled()
  })

  it('shows validation errors instead of saving', async () => {
    const { api } = setup()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Save as draft' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Choose a supplier.')
    expect(api.create).not.toHaveBeenCalled()
  })
})

describe('validate', () => {
  const ok = { supplierId: '1', invoiceNumber: 'A', invoiceDate: '2026-01-01', dueDate: '', currency: 'EUR', netAmount: '100', vatAmount: '23', grossAmount: '123', notes: '' }
  it('accepts a consistent invoice', () => expect(validate(ok)).toEqual([]))
  it('catches totals that do not add up', () => expect(validate({ ...ok, grossAmount: '130' })).toContain('Net + VAT must equal the total.'))
  it('catches a due date before the invoice date', () =>
    expect(validate({ ...ok, dueDate: '2025-12-01' })).toContain('Due date cannot be before the invoice date.'))
})
