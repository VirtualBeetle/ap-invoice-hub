import sql from 'mssql';
import type { InvoiceInput } from '../domain/schemas.js';
import type { AuditEntry, Invoice, InvoiceStatus, Supplier, Tenant, User } from '../domain/types.js';
import type { Store } from './store.js';

type Executor = sql.ConnectionPool | sql.Transaction;

const INVOICE_SELECT = `
  SELECT i.id, i.tenant_id, i.supplier_id, s.name AS supplier_name, i.invoice_number, i.invoice_date, i.due_date,
         i.currency, i.net_amount, i.vat_amount, i.gross_amount, i.status, i.notes, i.rejection_reason,
         i.created_by, i.approved_by, i.version, i.created_at, i.updated_at
  FROM invoices i JOIN suppliers s ON s.id = i.supplier_id AND s.tenant_id = i.tenant_id`;

const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toInvoice(r: any): Invoice {
  return {
    id: r.id,
    tenantId: r.tenant_id,
    supplierId: r.supplier_id,
    supplierName: r.supplier_name,
    invoiceNumber: r.invoice_number,
    invoiceDate: day(r.invoice_date)!,
    dueDate: day(r.due_date),
    currency: r.currency,
    netAmount: Number(r.net_amount),
    vatAmount: Number(r.vat_amount),
    grossAmount: Number(r.gross_amount),
    status: r.status,
    notes: r.notes,
    rejectionReason: r.rejection_reason,
    createdBy: r.created_by,
    approvedBy: r.approved_by,
    version: r.version,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

/** SQL Server implementation. All queries are parameterised and filtered by tenant_id. */
export class MssqlStore implements Store {
  constructor(
    private readonly pool: sql.ConnectionPool,
    private readonly exec: Executor = pool,
  ) {}

  private req() {
    return new sql.Request(this.exec as sql.ConnectionPool);
  }

  async listTenants(): Promise<Tenant[]> {
    return (await this.req().query<Tenant>('SELECT id, code, name FROM tenants ORDER BY id')).recordset;
  }

  async getTenant(id: number): Promise<Tenant | null> {
    const r = await this.req().input('id', sql.Int, id).query<Tenant>('SELECT id, code, name FROM tenants WHERE id = @id');
    return r.recordset[0] ?? null;
  }

  async listUsers(tenantId: number): Promise<User[]> {
    const r = await this.req().input('t', sql.Int, tenantId).query(
      'SELECT id, tenant_id, name, role, approval_limit FROM users WHERE tenant_id = @t ORDER BY id');
    return r.recordset.map(toUser);
  }

  async getUser(tenantId: number, userId: number): Promise<User | null> {
    const r = await this.req().input('t', sql.Int, tenantId).input('id', sql.Int, userId).query(
      'SELECT id, tenant_id, name, role, approval_limit FROM users WHERE tenant_id = @t AND id = @id');
    return r.recordset[0] ? toUser(r.recordset[0]) : null;
  }

  async listSuppliers(tenantId: number): Promise<Supplier[]> {
    const r = await this.req().input('t', sql.Int, tenantId).query(
      'SELECT id, tenant_id, name, vat_number FROM suppliers WHERE tenant_id = @t ORDER BY name');
    return r.recordset.map(toSupplier);
  }

  async getSupplier(tenantId: number, id: number): Promise<Supplier | null> {
    const r = await this.req().input('t', sql.Int, tenantId).input('id', sql.Int, id).query(
      'SELECT id, tenant_id, name, vat_number FROM suppliers WHERE tenant_id = @t AND id = @id');
    return r.recordset[0] ? toSupplier(r.recordset[0]) : null;
  }

  async createSupplier(tenantId: number, name: string, vatNumber: string | null): Promise<Supplier> {
    const r = await this.req()
      .input('t', sql.Int, tenantId).input('name', sql.NVarChar(120), name).input('vat', sql.NVarChar(30), vatNumber)
      .query('INSERT INTO suppliers (tenant_id, name, vat_number) OUTPUT inserted.* VALUES (@t, @name, @vat)');
    return toSupplier(r.recordset[0]);
  }

  async listInvoices(tenantId: number, status?: InvoiceStatus): Promise<Invoice[]> {
    const req = this.req().input('t', sql.Int, tenantId);
    let where = 'WHERE i.tenant_id = @t';
    if (status) {
      req.input('status', sql.NVarChar(16), status);
      where += ' AND i.status = @status';
    }
    return (await req.query(`${INVOICE_SELECT} ${where} ORDER BY i.id DESC`)).recordset.map(toInvoice);
  }

  async getInvoice(tenantId: number, id: number): Promise<Invoice | null> {
    const r = await this.req().input('t', sql.Int, tenantId).input('id', sql.Int, id)
      .query(`${INVOICE_SELECT} WHERE i.tenant_id = @t AND i.id = @id`);
    return r.recordset[0] ? toInvoice(r.recordset[0]) : null;
  }

  async findDuplicate(tenantId: number, supplierId: number, invoiceNumber: string, excludeId?: number) {
    const r = await this.req()
      .input('t', sql.Int, tenantId).input('s', sql.Int, supplierId)
      .input('n', sql.NVarChar(50), invoiceNumber.trim()).input('x', sql.Int, excludeId ?? 0)
      .query(`${INVOICE_SELECT} WHERE i.tenant_id = @t AND i.supplier_id = @s AND i.invoice_number = @n AND i.id <> @x`);
    return r.recordset[0] ? toInvoice(r.recordset[0]) : null;
  }

  private bindInvoice(req: sql.Request, input: InvoiceInput) {
    return req
      .input('supplierId', sql.Int, input.supplierId)
      .input('number', sql.NVarChar(50), input.invoiceNumber)
      .input('invoiceDate', sql.Date, input.invoiceDate)
      .input('dueDate', sql.Date, input.dueDate ?? null)
      .input('currency', sql.Char(3), input.currency)
      .input('net', sql.Decimal(18, 2), input.netAmount)
      .input('vat', sql.Decimal(18, 2), input.vatAmount)
      .input('gross', sql.Decimal(18, 2), input.grossAmount)
      .input('notes', sql.NVarChar(1000), input.notes ?? null);
  }

  async createInvoice(tenantId: number, input: InvoiceInput, userId: number): Promise<Invoice> {
    const r = await this.bindInvoice(this.req(), input)
      .input('t', sql.Int, tenantId).input('u', sql.Int, userId)
      .query(`INSERT INTO invoices (tenant_id, supplier_id, invoice_number, invoice_date, due_date, currency,
                                    net_amount, vat_amount, gross_amount, notes, created_by)
              OUTPUT inserted.id
              VALUES (@t, @supplierId, @number, @invoiceDate, @dueDate, @currency, @net, @vat, @gross, @notes, @u)`);
    return (await this.getInvoice(tenantId, r.recordset[0].id))!;
  }

  async updateInvoice(tenantId: number, id: number, version: number, input: InvoiceInput) {
    const r = await this.bindInvoice(this.req(), input)
      .input('t', sql.Int, tenantId).input('id', sql.Int, id).input('v', sql.Int, version)
      .query(`UPDATE invoices SET supplier_id = @supplierId, invoice_number = @number, invoice_date = @invoiceDate,
                due_date = @dueDate, currency = @currency, net_amount = @net, vat_amount = @vat, gross_amount = @gross,
                notes = @notes, version = version + 1, updated_at = SYSUTCDATETIME()
              WHERE tenant_id = @t AND id = @id AND version = @v`);
    return r.rowsAffected[0] === 1 ? this.getInvoice(tenantId, id) : null;
  }

  async setStatus(
    tenantId: number, id: number, version: number, status: InvoiceStatus,
    patch: { approvedBy?: number | null; rejectionReason?: string | null },
  ) {
    const req = this.req()
      .input('t', sql.Int, tenantId).input('id', sql.Int, id).input('v', sql.Int, version)
      .input('status', sql.NVarChar(16), status);
    const sets = ['status = @status', 'version = version + 1', 'updated_at = SYSUTCDATETIME()'];
    if (patch.approvedBy !== undefined) {
      req.input('approvedBy', sql.Int, patch.approvedBy);
      sets.push('approved_by = @approvedBy');
    }
    if (patch.rejectionReason !== undefined) {
      req.input('reason', sql.NVarChar(500), patch.rejectionReason);
      sets.push('rejection_reason = @reason');
    }
    const r = await req.query(`UPDATE invoices SET ${sets.join(', ')} WHERE tenant_id = @t AND id = @id AND version = @v`);
    return r.rowsAffected[0] === 1 ? this.getInvoice(tenantId, id) : null;
  }

  async addAudit(entry: Omit<AuditEntry, 'id' | 'at' | 'userName'>): Promise<void> {
    await this.req()
      .input('t', sql.Int, entry.tenantId).input('entity', sql.NVarChar(20), entry.entity)
      .input('entityId', sql.Int, entry.entityId).input('action', sql.NVarChar(30), entry.action)
      .input('u', sql.Int, entry.userId).input('details', sql.NVarChar(sql.MAX), entry.details)
      .query(`INSERT INTO audit_log (tenant_id, entity, entity_id, action, user_id, details)
              VALUES (@t, @entity, @entityId, @action, @u, @details)`);
  }

  async listAudit(tenantId: number, entityId: number): Promise<AuditEntry[]> {
    const r = await this.req().input('t', sql.Int, tenantId).input('e', sql.Int, entityId).query(
      `SELECT a.id, a.tenant_id, a.entity, a.entity_id, a.action, a.user_id, u.name AS user_name, a.details, a.at
       FROM audit_log a JOIN users u ON u.id = a.user_id
       WHERE a.tenant_id = @t AND a.entity = 'INVOICE' AND a.entity_id = @e ORDER BY a.id`);
    return r.recordset.map((a) => ({
      id: Number(a.id), tenantId: a.tenant_id, entity: a.entity, entityId: a.entity_id, action: a.action,
      userId: a.user_id, userName: a.user_name, details: a.details, at: new Date(a.at).toISOString(),
    }));
  }

  async inTransaction<T>(fn: (tx: Store) => Promise<T>): Promise<T> {
    const tx = new sql.Transaction(this.pool);
    await tx.begin();
    try {
      const result = await fn(new MssqlStore(this.pool, tx));
      await tx.commit();
      return result;
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toUser(r: any): User {
  return { id: r.id, tenantId: r.tenant_id, name: r.name, role: r.role, approvalLimit: Number(r.approval_limit) };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toSupplier(r: any): Supplier {
  return { id: r.id, tenantId: r.tenant_id, name: r.name, vatNumber: r.vat_number };
}
