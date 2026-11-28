import type { InvoiceInput } from '../domain/schemas.js';
import type { AuditEntry, Invoice, InvoiceStatus, Supplier, Tenant, User } from '../domain/types.js';
import type { Store } from './store.js';

interface Data {
  tenants: Tenant[];
  users: User[];
  suppliers: Supplier[];
  invoices: Invoice[];
  audit: AuditEntry[];
}

/** In-memory Store for unit tests and running without a database. Mirrors the SQL Server behaviour. */
export class MemoryStore implements Store {
  private data: Data;
  private seq = { supplier: 100, invoice: 1000, audit: 1 };

  constructor(seed?: Partial<Data>) {
    this.data = {
      tenants: seed?.tenants ?? [],
      users: seed?.users ?? [],
      suppliers: seed?.suppliers ?? [],
      invoices: seed?.invoices ?? [],
      audit: seed?.audit ?? [],
    };
  }

  async listTenants() { return [...this.data.tenants]; }
  async getTenant(id: number) { return this.data.tenants.find((t) => t.id === id) ?? null; }
  async listUsers(tenantId: number) { return this.data.users.filter((u) => u.tenantId === tenantId); }
  async getUser(tenantId: number, userId: number) {
    return this.data.users.find((u) => u.tenantId === tenantId && u.id === userId) ?? null;
  }

  async listSuppliers(tenantId: number) {
    return this.data.suppliers.filter((s) => s.tenantId === tenantId).sort((a, b) => a.name.localeCompare(b.name));
  }
  async getSupplier(tenantId: number, id: number) {
    return this.data.suppliers.find((s) => s.tenantId === tenantId && s.id === id) ?? null;
  }
  async createSupplier(tenantId: number, name: string, vatNumber: string | null) {
    const supplier = { id: ++this.seq.supplier, tenantId, name, vatNumber };
    this.data.suppliers.push(supplier);
    return supplier;
  }

  async listInvoices(tenantId: number, status?: InvoiceStatus) {
    return this.data.invoices
      .filter((i) => i.tenantId === tenantId && (!status || i.status === status))
      .sort((a, b) => b.id - a.id)
      .map((i) => ({ ...i }));
  }
  async getInvoice(tenantId: number, id: number) {
    const found = this.data.invoices.find((i) => i.tenantId === tenantId && i.id === id);
    return found ? { ...found } : null;
  }
  async findDuplicate(tenantId: number, supplierId: number, invoiceNumber: string, excludeId?: number) {
    const key = invoiceNumber.trim().toUpperCase();
    return (
      this.data.invoices.find(
        (i) => i.tenantId === tenantId && i.supplierId === supplierId &&
          i.invoiceNumber.toUpperCase() === key && i.id !== excludeId,
      ) ?? null
    );
  }
  async createInvoice(tenantId: number, input: InvoiceInput, userId: number) {
    const now = new Date().toISOString();
    const supplier = await this.getSupplier(tenantId, input.supplierId);
    const invoice: Invoice = {
      id: ++this.seq.invoice,
      tenantId,
      supplierId: input.supplierId,
      supplierName: supplier?.name ?? '',
      invoiceNumber: input.invoiceNumber,
      invoiceDate: input.invoiceDate,
      dueDate: input.dueDate ?? null,
      currency: input.currency,
      netAmount: input.netAmount,
      vatAmount: input.vatAmount,
      grossAmount: input.grossAmount,
      status: 'DRAFT',
      notes: input.notes ?? null,
      rejectionReason: null,
      createdBy: userId,
      approvedBy: null,
      version: 0,
      createdAt: now,
      updatedAt: now,
    };
    this.data.invoices.push(invoice);
    return { ...invoice };
  }
  async updateInvoice(tenantId: number, id: number, version: number, input: InvoiceInput) {
    const inv = this.data.invoices.find((i) => i.tenantId === tenantId && i.id === id);
    if (!inv || inv.version !== version) return null;
    const supplier = await this.getSupplier(tenantId, input.supplierId);
    Object.assign(inv, {
      ...input,
      dueDate: input.dueDate ?? null,
      notes: input.notes ?? null,
      supplierName: supplier?.name ?? '',
      version: inv.version + 1,
      updatedAt: new Date().toISOString(),
    });
    return { ...inv };
  }
  async setStatus(
    tenantId: number, id: number, version: number, status: InvoiceStatus,
    patch: { approvedBy?: number | null; rejectionReason?: string | null },
  ) {
    const inv = this.data.invoices.find((i) => i.tenantId === tenantId && i.id === id);
    if (!inv || inv.version !== version) return null;
    inv.status = status;
    if (patch.approvedBy !== undefined) inv.approvedBy = patch.approvedBy;
    if (patch.rejectionReason !== undefined) inv.rejectionReason = patch.rejectionReason;
    inv.version += 1;
    inv.updatedAt = new Date().toISOString();
    return { ...inv };
  }

  async addAudit(entry: Omit<AuditEntry, 'id' | 'at' | 'userName'>) {
    const user = await this.getUser(entry.tenantId, entry.userId);
    this.data.audit.push({ ...entry, id: this.seq.audit++, at: new Date().toISOString(), userName: user?.name ?? '' });
  }
  async listAudit(tenantId: number, entityId: number) {
    return this.data.audit.filter((a) => a.tenantId === tenantId && a.entityId === entityId).sort((a, b) => a.id - b.id);
  }

  async inTransaction<T>(fn: (tx: Store) => Promise<T>): Promise<T> {
    // Snapshot and restore on failure, so tests see the same all-or-nothing behaviour as SQL Server.
    const snapshot = structuredClone(this.data);
    const seq = { ...this.seq };
    try {
      return await fn(this);
    } catch (err) {
      this.data = snapshot;
      this.seq = seq;
      throw err;
    }
  }
}
