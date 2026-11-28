import { conflict, forbidden } from './errors.js';
import type { Invoice, InvoiceStatus, User } from './types.js';

export type Action = 'SUBMIT' | 'APPROVE' | 'REJECT' | 'REOPEN' | 'EXPORT';

const transitions: Record<Action, { from: InvoiceStatus[]; to: InvoiceStatus }> = {
  SUBMIT: { from: ['DRAFT'], to: 'SUBMITTED' },
  APPROVE: { from: ['SUBMITTED'], to: 'APPROVED' },
  REJECT: { from: ['SUBMITTED'], to: 'REJECTED' },
  REOPEN: { from: ['REJECTED'], to: 'DRAFT' },
  EXPORT: { from: ['APPROVED'], to: 'EXPORTED' },
};

/** Only drafts can be edited; everything after submission is locked for the audit trail. */
export function canEdit(invoice: Invoice): boolean {
  return invoice.status === 'DRAFT';
}

/**
 * Applies the approval rules and returns the next status, or throws.
 *  - the status must allow the action
 *  - approving needs the APPROVER/ADMIN role and a high enough approval limit
 *  - segregation of duties: nobody approves an invoice they entered
 */
export function nextStatus(invoice: Invoice, action: Action, user: User): InvoiceStatus {
  const rule = transitions[action];
  if (!rule.from.includes(invoice.status)) {
    throw conflict(`Cannot ${action.toLowerCase()} an invoice that is ${invoice.status}`);
  }
  if (action === 'APPROVE' || action === 'REJECT') {
    if (user.role === 'CLERK') {
      throw forbidden('Only approvers can approve or reject invoices');
    }
    if (invoice.createdBy === user.id) {
      throw forbidden('Segregation of duties: you cannot approve or reject an invoice you entered');
    }
  }
  if (action === 'APPROVE' && invoice.grossAmount > user.approvalLimit) {
    throw forbidden(
      `Amount ${invoice.grossAmount.toFixed(2)} is above your approval limit of ${user.approvalLimit.toFixed(2)}`,
    );
  }
  if (action === 'EXPORT' && user.role === 'CLERK') {
    throw forbidden('Only approvers or admins can export to finance');
  }
  return rule.to;
}

/** Actions the UI should offer this user for this invoice. */
export function availableActions(invoice: Invoice, user: User): Action[] {
  return (Object.keys(transitions) as Action[]).filter((action) => {
    try {
      nextStatus(invoice, action, user);
      return true;
    } catch {
      return false;
    }
  });
}
