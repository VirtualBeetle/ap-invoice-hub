export type Role = 'CLERK' | 'APPROVER' | 'ADMIN'
export type InvoiceStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'EXPORTED'
export type Action = 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REOPEN' | 'EXPORT'

export interface User { id: number; tenantId: number; name: string; role: Role; approvalLimit: number }
export interface Company { id: number; code: string; name: string; users: User[] }
export interface Identity { tenantId: number; userId: number }
export interface Supplier { id: number; name: string; vatNumber: string | null }

export interface Invoice {
  id: number
  supplierId: number
  supplierName: string
  invoiceNumber: string
  invoiceDate: string
  dueDate: string | null
  currency: string
  netAmount: number
  vatAmount: number
  grossAmount: number
  status: InvoiceStatus
  notes: string | null
  rejectionReason: string | null
  createdBy: number
  approvedBy: number | null
  version: number
  createdAt: string
  updatedAt: string
  actions: Action[]
}

export interface InvoiceInput {
  supplierId: number
  invoiceNumber: string
  invoiceDate: string
  dueDate: string | null
  currency: string
  netAmount: number
  vatAmount: number
  grossAmount: number
  notes: string | null
}

export interface AuditEntry { id: number; action: string; userName: string; details: string | null; at: string }

export interface Extraction {
  source: 'claude' | 'rules'
  fields: {
    supplierId: number | null
    supplierName: string | null
    invoiceNumber: string | null
    invoiceDate: string | null
    dueDate: string | null
    currency: string | null
    netAmount: number | null
    vatAmount: number | null
    grossAmount: number | null
  }
  warnings: string[]
}
