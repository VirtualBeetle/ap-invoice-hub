import type { Store } from '../repo/store.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import type { InvoiceInput } from './schemas.js';
import type { Actor, Invoice } from './types.js';
import { type Action, availableActions, canEdit, nextStatus } from './workflow.js';

export interface InvoiceView extends Invoice {
  actions: Action[];
}

/** Business rules for AP invoices. Every change and its audit entry are written in one transaction. */
export class InvoiceService {
  constructor(private readonly store: Store) {}

  private view(invoice: Invoice, actor: Actor): InvoiceView {
    return { ...invoice, actions: availableActions(invoice, actor.user) };
  }

  async list(actor: Actor, status?: Invoice['status']): Promise<InvoiceView[]> {
    return (await this.store.listInvoices(actor.tenant.id, status)).map((i) => this.view(i, actor));
  }

  async get(actor: Actor, id: number): Promise<InvoiceView> {
    const invoice = await this.store.getInvoice(actor.tenant.id, id);
    if (!invoice) throw notFound('Invoice');
    return this.view(invoice, actor);
  }

  async create(actor: Actor, input: InvoiceInput): Promise<InvoiceView> {
    return this.store.inTransaction(async (tx) => {
      await this.checkSupplierAndDuplicate(tx, actor, input);
      const invoice = await tx.createInvoice(actor.tenant.id, input, actor.user.id);
      await tx.addAudit({
        tenantId: actor.tenant.id, entity: 'INVOICE', entityId: invoice.id, action: 'CREATED',
        userId: actor.user.id, details: `${input.invoiceNumber} for ${input.grossAmount.toFixed(2)} ${input.currency}`,
      });
      return this.view(invoice, actor);
    });
  }

  async update(actor: Actor, id: number, version: number, input: InvoiceInput): Promise<InvoiceView> {
    return this.store.inTransaction(async (tx) => {
      const current = await tx.getInvoice(actor.tenant.id, id);
      if (!current) throw notFound('Invoice');
      if (!canEdit(current)) throw conflict(`A ${current.status} invoice can no longer be edited`);
      await this.checkSupplierAndDuplicate(tx, actor, input, id);
      const updated = await tx.updateInvoice(actor.tenant.id, id, version, input);
      if (!updated) throw conflict('This invoice was changed by someone else. Reload and try again.');
      await tx.addAudit({
        tenantId: actor.tenant.id, entity: 'INVOICE', entityId: id, action: 'EDITED',
        userId: actor.user.id, details: describeChanges(current, updated),
      });
      return this.view(updated, actor);
    });
  }

  async act(actor: Actor, id: number, version: number, action: Action, reason?: string): Promise<InvoiceView> {
    return this.store.inTransaction(async (tx) => {
      const current = await tx.getInvoice(actor.tenant.id, id);
      if (!current) throw notFound('Invoice');
      if (current.version !== version) throw conflict('This invoice was changed by someone else. Reload and try again.');
      if (action === 'REJECT' && !reason) throw badRequest('A reason is required to reject an invoice');

      const status = nextStatus(current, action, actor.user);
      const patch =
        action === 'APPROVE' ? { approvedBy: actor.user.id }
        : action === 'REJECT' ? { rejectionReason: reason ?? null }
        : action === 'REOPEN' ? { rejectionReason: null, approvedBy: null }
        : {};
      const updated = await tx.setStatus(actor.tenant.id, id, version, status, patch);
      if (!updated) throw conflict('This invoice was changed by someone else. Reload and try again.');
      await tx.addAudit({
        tenantId: actor.tenant.id, entity: 'INVOICE', entityId: id, action,
        userId: actor.user.id, details: reason ? `Reason: ${reason}` : `${current.status} -> ${status}`,
      });
      return this.view(updated, actor);
    });
  }

  /** Marks every APPROVED invoice as EXPORTED and returns them, for the finance system CSV. */
  async exportApproved(actor: Actor): Promise<Invoice[]> {
    if (actor.user.role === 'CLERK') throw forbidden('Only approvers or admins can export to finance');
    return this.store.inTransaction(async (tx) => {
      const approved = await tx.listInvoices(actor.tenant.id, 'APPROVED');
      const exported: Invoice[] = [];
      for (const invoice of approved) {
        nextStatus(invoice, 'EXPORT', actor.user); // throws if this user may not export
        const updated = await tx.setStatus(actor.tenant.id, invoice.id, invoice.version, 'EXPORTED', {});
        if (!updated) throw conflict('An invoice changed during export. Try again.');
        await tx.addAudit({
          tenantId: actor.tenant.id, entity: 'INVOICE', entityId: invoice.id, action: 'EXPORT',
          userId: actor.user.id, details: 'Exported to finance CSV',
        });
        exported.push(updated);
      }
      return exported;
    });
  }

  private async checkSupplierAndDuplicate(tx: Store, actor: Actor, input: InvoiceInput, excludeId?: number) {
    if (!(await tx.getSupplier(actor.tenant.id, input.supplierId))) throw badRequest('Unknown supplier for this company');
    const dup = await tx.findDuplicate(actor.tenant.id, input.supplierId, input.invoiceNumber, excludeId);
    if (dup) throw conflict(`Possible duplicate: invoice ${dup.invoiceNumber} from this supplier already exists (#${dup.id})`);
  }
}

function describeChanges(before: Invoice, after: Invoice): string {
  const fields: (keyof Invoice)[] = ['supplierName', 'invoiceNumber', 'invoiceDate', 'dueDate', 'currency', 'netAmount', 'vatAmount', 'grossAmount', 'notes'];
  const changes = fields
    .filter((f) => before[f] !== after[f])
    .map((f) => `${f}: ${before[f] ?? '-'} -> ${after[f] ?? '-'}`);
  return changes.length ? changes.join('; ') : 'No field changes';
}
