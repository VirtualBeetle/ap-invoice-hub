import { useCallback, useEffect, useMemo, useState } from 'react'
import { createApi } from './api'
import { InvoiceDetail } from './components/InvoiceDetail'
import { InvoiceForm } from './components/InvoiceForm'
import { InvoiceList } from './components/InvoiceList'
import type { Company, Identity, Invoice, InvoiceStatus, Supplier } from './types'
import './App.css'

type Pane = { kind: 'none' } | { kind: 'new' } | { kind: 'view'; id: number } | { kind: 'edit'; id: number }

const STORAGE_KEY = 'ap-demo-identity'

function loadIdentity(): Identity | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Identity) : null
  } catch {
    return null
  }
}

export default function App() {
  const [directory, setDirectory] = useState<Company[]>([])
  const [identity, setIdentity] = useState<Identity | null>(loadIdentity)
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [filter, setFilter] = useState<InvoiceStatus | 'ALL'>('ALL')
  const [pane, setPane] = useState<Pane>({ kind: 'none' })
  const [message, setMessage] = useState<{ type: 'error' | 'ok'; text: string } | null>(null)

  const api = useMemo(() => createApi(identity), [identity])
  const company = directory.find((c) => c.id === identity?.tenantId)
  const user = company?.users.find((u) => u.id === identity?.userId)

  useEffect(() => {
    createApi(null).directory().then(setDirectory).catch(() => setMessage({ type: 'error', text: 'Cannot reach the API. Is it running?' }))
  }, [])

  useEffect(() => {
    // fall back to the first user if the stored identity is not valid any more
    if (directory.length && !user) {
      const c = directory[0]
      setIdentity({ tenantId: c.id, userId: c.users[0].id })
    }
  }, [directory, user])

  useEffect(() => {
    try { if (identity) localStorage.setItem(STORAGE_KEY, JSON.stringify(identity)) } catch { /* storage unavailable */ }
  }, [identity])

  const refresh = useCallback(async () => {
    if (!user) return
    const [inv, sup] = await Promise.all([api.invoices(), api.suppliers()])
    setInvoices(inv)
    setSuppliers(sup)
  }, [api, user])

  useEffect(() => {
    setPane({ kind: 'none' })
    refresh().catch((e) => setMessage({ type: 'error', text: e.message }))
  }, [refresh])

  const upsert = (inv: Invoice) => {
    setInvoices((list) => (list.some((i) => i.id === inv.id) ? list.map((i) => (i.id === inv.id ? inv : i)) : [inv, ...list]))
    setPane({ kind: 'view', id: inv.id })
  }

  async function exportApproved() {
    try {
      const csv = await api.exportCsv()
      const rows = csv.trim().split('\n').length - 1
      if (rows === 0) {
        setMessage({ type: 'ok', text: 'Nothing to export: no approved invoices.' })
        return
      }
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
      const a = Object.assign(document.createElement('a'), { href: url, download: `ap-export-${new Date().toISOString().slice(0, 10)}.csv` })
      a.click()
      URL.revokeObjectURL(url)
      setMessage({ type: 'ok', text: `Exported ${rows} invoice(s) to the finance CSV.` })
      await refresh()
    } catch (e) {
      setMessage({ type: 'error', text: (e as Error).message })
    }
  }

  useEffect(() => {
    // on phones the pane sits under the list, so bring it into view
    if (pane.kind !== 'none' && window.innerWidth < 860) {
      document.getElementById('pane')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [pane])

  const selected = pane.kind === 'view' || pane.kind === 'edit' ? invoices.find((i) => i.id === pane.id) : undefined
  const canExport = user && user.role !== 'CLERK'

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">AP Invoice Hub <span className="muted">demo</span></div>
        <div className="who">
          <label>Company
            <select value={identity?.tenantId ?? ''} onChange={(e) => {
              const c = directory.find((d) => d.id === Number(e.target.value))
              if (c) setIdentity({ tenantId: c.id, userId: c.users[0].id })
            }}>
              {directory.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <label>Signed in as
            <select value={identity?.userId ?? ''} onChange={(e) => identity && setIdentity({ ...identity, userId: Number(e.target.value) })}>
              {company?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </label>
        </div>
      </header>

      {message && (
        <div className={`banner ${message.type}`} role={message.type === 'error' ? 'alert' : 'status'}>
          {message.text}
          <button className="link" onClick={() => setMessage(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      <div className="toolbar">
        <h1>Supplier invoices</h1>
        <div className="buttons">
          {canExport && <button className="secondary" onClick={exportApproved}>Export approved to finance</button>}
          <button onClick={() => setPane({ kind: 'new' })}>New invoice</button>
        </div>
      </div>

      <main className={pane.kind === 'none' ? 'layout' : 'layout with-pane'}>
        <InvoiceList invoices={invoices} filter={filter} onFilter={setFilter}
          selectedId={selected?.id ?? null} onSelect={(id) => setPane({ kind: 'view', id })} />

        <div id="pane">
        {pane.kind === 'new' && (
          <InvoiceForm api={api} suppliers={suppliers} onSaved={upsert} onCancel={() => setPane({ kind: 'none' })} />
        )}
        {pane.kind === 'edit' && selected && (
          <InvoiceForm api={api} suppliers={suppliers} existing={selected} onSaved={upsert} onCancel={() => setPane({ kind: 'view', id: selected.id })} />
        )}
        {pane.kind === 'view' && selected && user && (
          <InvoiceDetail api={api} invoice={selected} user={user} onChanged={upsert}
            onEdit={() => setPane({ kind: 'edit', id: selected.id })}
            onError={(text) => {
              setMessage({ type: 'error', text })
              if (/changed by someone else/.test(text)) refresh()
            }} />
        )}
        </div>
      </main>
    </div>
  )
}
