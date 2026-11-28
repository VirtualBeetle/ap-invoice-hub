export type Role = 'CLERK' | 'APPROVER' | 'ADMIN';

export type InvoiceStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'EXPORTED';

export interface Tenant {
  id: number;
  code: string;
  name: string;
}

export interface User {
  id: number;
  tenantId: number;
  name: string;
  role: Role;
  /** Highest gross amount this user may approve. 0 for non-approvers. */
  approvalLimit: number;
}

export interface Supplier {
  id: number;
  tenantId: number;
  name: string;
  vatNumber: string | null;
}

export interface Invoice {
  id: number;
  tenantId: number;
  supplierId: number;
  supplierName: string;
  invoiceNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string | null;
  currency: string;
  netAmount: number;
  vatAmount: number;
  grossAmount: number;
  status: InvoiceStatus;
  notes: string | null;
  rejectionReason: string | null;
  createdBy: number;
  approvedBy: number | null;
  /** Incremented on every change; used for optimistic concurrency. */
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEntry {
  id: number;
  tenantId: number;
  entity: 'INVOICE';
  entityId: number;
  action: string;
  userId: number;
  userName: string;
  details: string | null;
  at: string;
}

/** Who is making the request. Resolved by the tenant middleware. */
export interface Actor {
  tenant: Tenant;
  user: User;
}
