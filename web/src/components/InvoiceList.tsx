import { date, money } from '../format'
import type { Invoice, InvoiceStatus } from '../types'
import { StatusBadge } from './StatusBadge'

const FILTERS: (InvoiceStatus | 'ALL')[] = ['ALL', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'EXPORTED']

interface Props {
  invoices: Invoice[]
  filter: InvoiceStatus | 'ALL'
  onFilter: (f: InvoiceStatus | 'ALL') => void
  selectedId: number | null
  onSelect: (id: number) => void
}

export function InvoiceList({ invoices, filter, onFilter, selectedId, onSelect }: Props) {
  const shown = filter === 'ALL' ? invoices : invoices.filter((i) => i.status === filter)
  const count = (s: InvoiceStatus) => invoices.filter((i) => i.status === s).length
  const awaiting = invoices.filter((i) => i.status === 'SUBMITTED')

  return (
    <section className="panel">
      <div className="kpis">
        <div><span>Awaiting approval</span><b>{awaiting.length}</b></div>
        <div><span>Value awaiting</span><b>{money(awaiting.reduce((s, i) => s + i.grossAmount, 0))}</b></div>
        <div><span>Ready to export</span><b>{count('APPROVED')}</b></div>
        <div><span>Drafts</span><b>{count('DRAFT')}</b></div>
      </div>

      <div className="chips" role="tablist" aria-label="Filter by status">
        {FILTERS.map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} className={filter === f ? 'chip active' : 'chip'} onClick={() => onFilter(f)}>
            {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
            <small>{f === 'ALL' ? invoices.length : count(f)}</small>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="muted">No invoices here yet.</p>
      ) : (
        <ul className="invoice-list">
          {shown.map((i) => (
            <li key={i.id}>
              <button className={i.id === selectedId ? 'row selected' : 'row'} onClick={() => onSelect(i.id)}>
                <span className="row-main">
                  <strong>{i.supplierName}</strong>
                  <span className="muted">{i.invoiceNumber} · {date(i.invoiceDate)}</span>
                </span>
                <span className="row-side">
                  <b>{money(i.grossAmount, i.currency)}</b>
                  <StatusBadge status={i.status} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
