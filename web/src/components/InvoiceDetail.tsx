import { useEffect, useState } from 'react'
import type { Api } from '../api'
import { actionLabel, date, dateTime, money } from '../format'
import type { Action, AuditEntry, Invoice, User } from '../types'
import { StatusBadge } from './StatusBadge'

interface Props {
  api: Api
  invoice: Invoice
  user: User
  onChanged: (invoice: Invoice) => void
  onEdit: () => void
  onError: (message: string) => void
}

export function InvoiceDetail({ api, invoice, user, onChanged, onEdit, onError }: Props) {
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    api.audit(invoice.id).then((a) => live && setAudit(a)).catch(() => live && setAudit([]))
    return () => { live = false }
  }, [api, invoice.id, invoice.version])

  async function run(action: Action) {
    if (action === 'REJECT' && !reason.trim()) {
      onError('Add a reason before rejecting.')
      return
    }
    setBusy(true)
    try {
      onChanged(await api.act(invoice.id, invoice.version, action, action === 'REJECT' ? reason.trim() : undefined))
      setReason('')
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setBusy(false)
    }
  }

  const workflowActions = invoice.actions.filter((a) => a !== 'EXPORT')
  const blockedNote =
    invoice.status === 'SUBMITTED' && !invoice.actions.includes('APPROVE')
      ? invoice.createdBy === user.id
        ? 'You entered this invoice, so someone else must approve it.'
        : user.role === 'CLERK'
          ? 'Waiting for an approver.'
          : `Above your approval limit of ${money(user.approvalLimit)}.`
      : null

  return (
    <section className="panel detail">
      <header className="detail-head">
        <div>
          <h2>{invoice.supplierName}</h2>
          <p className="muted">Invoice {invoice.invoiceNumber}</p>
        </div>
        <StatusBadge status={invoice.status} />
      </header>

      <dl className="facts">
        <div><dt>Invoice date</dt><dd>{date(invoice.invoiceDate)}</dd></div>
        <div><dt>Due</dt><dd>{date(invoice.dueDate)}</dd></div>
        <div><dt>Net</dt><dd>{money(invoice.netAmount, invoice.currency)}</dd></div>
        <div><dt>VAT</dt><dd>{money(invoice.vatAmount, invoice.currency)}</dd></div>
        <div className="total"><dt>Total</dt><dd>{money(invoice.grossAmount, invoice.currency)}</dd></div>
      </dl>
      {invoice.notes && <p className="note">{invoice.notes}</p>}
      {invoice.rejectionReason && <p className="note reject">Rejected: {invoice.rejectionReason}</p>}

      {invoice.status === 'SUBMITTED' && invoice.actions.includes('REJECT') && (
        <label className="reason">Reason (needed to reject)
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. no matching purchase order" />
        </label>
      )}
      {blockedNote && <p className="muted">{blockedNote}</p>}

      <div className="buttons">
        {invoice.status === 'DRAFT' && <button className="secondary" onClick={onEdit}>Edit</button>}
        {workflowActions.map((a) => (
          <button key={a} disabled={busy} className={a === 'REJECT' ? 'danger' : undefined} onClick={() => run(a)}>
            {actionLabel[a]}
          </button>
        ))}
      </div>

      <h3>Audit trail</h3>
      <ol className="audit">
        {audit.map((a) => (
          <li key={a.id}>
            <b>{a.action}</b> by {a.userName}<span className="muted"> · {dateTime(a.at)}</span>
            {a.details && <div className="muted small">{a.details}</div>}
          </li>
        ))}
      </ol>
    </section>
  )
}
