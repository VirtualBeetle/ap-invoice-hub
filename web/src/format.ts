export const money = (amount: number, currency = 'EUR') =>
  new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(amount)

export const date = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('en-IE', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso)) : '—'

export const dateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-IE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

export const statusLabel: Record<string, string> = {
  DRAFT: 'Draft', SUBMITTED: 'Awaiting approval', APPROVED: 'Approved', REJECTED: 'Rejected', EXPORTED: 'Exported',
}

export const actionLabel: Record<string, string> = {
  SUBMIT: 'Submit for approval', APPROVE: 'Approve', REJECT: 'Reject', REOPEN: 'Reopen as draft', EXPORT: 'Export',
}
