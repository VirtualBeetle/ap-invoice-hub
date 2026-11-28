import type { Action, AuditEntry, Company, Extraction, Identity, Invoice, InvoiceInput, InvoiceStatus, Supplier } from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** REST client. The demo identity is sent as headers; a real deployment would send a bearer token instead. */
export function createApi(identity: Identity | null) {
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const headers = new Headers(init.headers)
    if (init.body) headers.set('Content-Type', 'application/json')
    if (identity) {
      headers.set('X-Tenant-Id', String(identity.tenantId))
      headers.set('X-User-Id', String(identity.userId))
    }
    const res = await fetch(path, { ...init, headers })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new ApiError(res.status, body.error ?? `Request failed (${res.status})`)
    }
    const type = res.headers.get('content-type') ?? ''
    return (type.includes('application/json') ? res.json() : res.text()) as Promise<T>
  }

  return {
    directory: () => call<Company[]>('/api/directory'),
    suppliers: () => call<Supplier[]>('/api/suppliers'),
    invoices: (status?: InvoiceStatus) => call<Invoice[]>(`/api/invoices${status ? `?status=${status}` : ''}`),
    invoice: (id: number) => call<Invoice>(`/api/invoices/${id}`),
    audit: (id: number) => call<AuditEntry[]>(`/api/invoices/${id}/audit`),
    create: (data: InvoiceInput) => call<Invoice>('/api/invoices', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, version: number, data: InvoiceInput) =>
      call<Invoice>(`/api/invoices/${id}`, { method: 'PUT', body: JSON.stringify({ version, data }) }),
    act: (id: number, version: number, action: Action, reason?: string) =>
      call<Invoice>(`/api/invoices/${id}/actions`, { method: 'POST', body: JSON.stringify({ action, version, reason }) }),
    exportCsv: () => call<string>('/api/exports', { method: 'POST' }),
    extract: (text: string) => call<Extraction>('/api/ai/extract', { method: 'POST', body: JSON.stringify({ text }) }),
  }
}

export type Api = ReturnType<typeof createApi>
