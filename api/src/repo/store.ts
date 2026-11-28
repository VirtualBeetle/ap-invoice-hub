import type { InvoiceInput } from '../domain/schemas.js';
import type { AuditEntry, Invoice, InvoiceStatus, Supplier, Tenant, User } from '../domain/types.js';

/**
 * Data access. Every method that touches business data takes tenantId, so one tenant
 * can never read or change another tenant's rows.
 */
export interface Store {
  listTenants(): Promise<Tenant[]>;
  getTenant(id: number): Promise<Tenant | null>;
  listUsers(tenantId: number): Promise<User[]>;
  getUser(tenantId: number, userId: number): Promise<User | null>;

  listSuppliers(tenantId: number): Promise<Supplier[]>;
  getSupplier(tenantId: number, id: number): Promise<Supplier | null>;
  createSupplier(tenantId: number, name: string, vatNumber: string | null): Promise<Supplier>;

  listInvoices(tenantId: number, status?: InvoiceStatus): Promise<Invoice[]>;
  getInvoice(tenantId: number, id: number): Promise<Invoice | null>;
  findDuplicate(tenantId: number, supplierId: number, invoiceNumber: string, excludeId?: number): Promise<Invoice | null>;
  createInvoice(tenantId: number, input: InvoiceInput, userId: number): Promise<Invoice>;
  /** Returns null when the version no longer matches (someone else saved first). */
  updateInvoice(tenantId: number, id: number, version: number, input: InvoiceInput): Promise<Invoice | null>;
  setStatus(
    tenantId: number,
    id: number,
    version: number,
    status: InvoiceStatus,
    patch: { approvedBy?: number | null; rejectionReason?: string | null },
  ): Promise<Invoice | null>;

  addAudit(entry: Omit<AuditEntry, 'id' | 'at' | 'userName'>): Promise<void>;
  listAudit(tenantId: number, entityId: number): Promise<AuditEntry[]>;

  /** Runs fn so that the business change and its audit entry are saved together or not at all. */
  inTransaction<T>(fn: (tx: Store) => Promise<T>): Promise<T>;
}
