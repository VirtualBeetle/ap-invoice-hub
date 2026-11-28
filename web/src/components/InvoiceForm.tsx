import { useState, type FormEvent } from 'react'
import { ApiError, type Api } from '../api'
import type { Extraction, Invoice, InvoiceInput, Supplier } from '../types'

interface Props {
  api: Api
  suppliers: Supplier[]
  existing?: Invoice
  onSaved: (invoice: Invoice) => void
  onCancel: () => void
}

type Field = keyof InvoiceInput
type FormState = Record<Field, string>

const toState = (i?: Invoice): FormState => ({
  supplierId: i ? String(i.supplierId) : '',
  invoiceNumber: i?.invoiceNumber ?? '',
  invoiceDate: i?.invoiceDate ?? '',
  dueDate: i?.dueDate ?? '',
  currency: i?.currency ?? 'EUR',
  netAmount: i ? i.netAmount.toFixed(2) : '',
  vatAmount: i ? i.vatAmount.toFixed(2) : '',
  grossAmount: i ? i.grossAmount.toFixed(2) : '',
  notes: i?.notes ?? '',
})

/** Client-side checks mirror the API's, so people see problems before they submit. */
export function validate(f: FormState): string[] {
  const errors: string[] = []
  if (!f.supplierId) errors.push('Choose a supplier.')
  if (!f.invoiceNumber.trim()) errors.push('Enter the invoice number.')
  if (!f.invoiceDate) errors.push('Enter the invoice date.')
  if (f.dueDate && f.invoiceDate && f.dueDate < f.invoiceDate) errors.push('Due date cannot be before the invoice date.')
  const [net, vat, gross] = [f.netAmount, f.vatAmount, f.grossAmount].map(Number)
  if ([f.netAmount, f.vatAmount, f.grossAmount].some((v) => v === '' || Number.isNaN(Number(v)) || Number(v) < 0)) {
    errors.push('Enter net, VAT and total as positive amounts.')
  } else if (Math.abs(net + vat - gross) >= 0.01) {
    errors.push('Net + VAT must equal the total.')
  }
  return errors
}

export function InvoiceForm({ api, suppliers, existing, onSaved, onCancel }: Props) {
  const [form, setForm] = useState<FormState>(toState(existing))
  const [aiFields, setAiFields] = useState<Set<Field>>(new Set())
  const [pasted, setPasted] = useState('')
  const [extraction, setExtraction] = useState<Extraction | null>(null)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState<string[]>([])

  const set = (field: Field, value: string) => {
    setForm((f) => ({ ...f, [field]: value }))
    setAiFields((s) => { const n = new Set(s); n.delete(field); return n }) // edited by a person now
  }

  async function runExtraction() {
    setBusy(true)
    setErrors([])
    try {
      const result = await api.extract(pasted)
      setExtraction(result)
      const filled = new Set<Field>()
      const next = { ...form }
      const put = (field: Field, value: string | number | null | undefined, fmt = (v: string | number) => String(v)) => {
        if (value === null || value === undefined || value === '') return
        next[field] = fmt(value)
        filled.add(field)
      }
      put('supplierId', result.fields.supplierId)
      put('invoiceNumber', result.fields.invoiceNumber)
      put('invoiceDate', result.fields.invoiceDate)
      put('dueDate', result.fields.dueDate)
      put('currency', result.fields.currency)
      const twoDp = (v: string | number) => Number(v).toFixed(2)
      put('netAmount', result.fields.netAmount, twoDp)
      put('vatAmount', result.fields.vatAmount, twoDp)
      put('grossAmount', result.fields.grossAmount, twoDp)
      setForm(next)
      setAiFields(filled)
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Extraction failed'])
    } finally {
      setBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problems = validate(form)
    setErrors(problems)
    if (problems.length) return
    const data: InvoiceInput = {
      supplierId: Number(form.supplierId),
      invoiceNumber: form.invoiceNumber.trim(),
      invoiceDate: form.invoiceDate,
      dueDate: form.dueDate || null,
      currency: form.currency.toUpperCase(),
      netAmount: Number(form.netAmount),
      vatAmount: Number(form.vatAmount),
      grossAmount: Number(form.grossAmount),
      notes: form.notes.trim() || null,
    }
    setBusy(true)
    try {
      onSaved(existing ? await api.update(existing.id, existing.version, data) : await api.create(data))
    } catch (err) {
      setErrors([err instanceof ApiError ? err.message : 'Could not save the invoice'])
    } finally {
      setBusy(false)
    }
  }

  const cls = (field: Field) => (aiFields.has(field) ? 'ai-filled' : undefined)

  return (
    <form className="panel form" onSubmit={submit} noValidate>
      <h2>{existing ? `Edit ${existing.invoiceNumber}` : 'New supplier invoice'}</h2>

      {!existing && (
        <details className="ai-box" open>
          <summary>Fill from invoice text (AI-assisted)</summary>
          <p className="muted">
            Paste the text of a PDF or email invoice. Bank and card numbers are removed before it is processed.
            Suggestions are highlighted: check each one against the invoice before saving.
          </p>
          <textarea aria-label="Invoice text" rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste invoice text here…" />
          <button type="button" className="secondary" disabled={busy || pasted.trim().length < 10} onClick={runExtraction}>
            {busy ? 'Reading…' : 'Suggest fields'}
          </button>
          {extraction && (
            <div className="ai-result" role="status">
              Suggested by {extraction.source === 'claude' ? 'Claude' : 'the rule-based parser'}. {aiFields.size} field(s) filled — please review.
              {extraction.warnings.length > 0 && (
                <ul className="warnings">{extraction.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
              )}
            </div>
          )}
        </details>
      )}

      <div className="grid">
        <label className="span2">Supplier
          <select className={cls('supplierId')} value={form.supplierId} onChange={(e) => set('supplierId', e.target.value)}>
            <option value="">Choose…</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label>Invoice number<input className={cls('invoiceNumber')} value={form.invoiceNumber} onChange={(e) => set('invoiceNumber', e.target.value)} /></label>
        <label>Currency
          <select className={cls('currency')} value={form.currency} onChange={(e) => set('currency', e.target.value)}>
            <option>EUR</option><option>GBP</option>
          </select>
        </label>
        <label>Invoice date<input type="date" className={cls('invoiceDate')} value={form.invoiceDate} onChange={(e) => set('invoiceDate', e.target.value)} /></label>
        <label>Due date<input type="date" className={cls('dueDate')} value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} /></label>
        <label>Net<input inputMode="decimal" className={cls('netAmount')} value={form.netAmount} onChange={(e) => set('netAmount', e.target.value)} /></label>
        <label>VAT<input inputMode="decimal" className={cls('vatAmount')} value={form.vatAmount} onChange={(e) => set('vatAmount', e.target.value)} /></label>
        <label>Total<input inputMode="decimal" className={cls('grossAmount')} value={form.grossAmount} onChange={(e) => set('grossAmount', e.target.value)} /></label>
        <label className="span2">Notes<textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></label>
      </div>

      {errors.length > 0 && <ul className="errors" role="alert">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}

      <div className="buttons">
        <button type="submit" disabled={busy}>{existing ? 'Save changes' : 'Save as draft'}</button>
        <button type="button" className="secondary" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
