import { describe, expect, it } from 'vitest';
import type { Invoice, User } from '../src/domain/types.js';
import { availableActions, nextStatus } from '../src/domain/workflow.js';

const user = (o: Partial<User>): User => ({ id: 9, tenantId: 1, name: 'x', role: 'APPROVER', approvalLimit: 5000, ...o });
const invoice = (o: Partial<Invoice>): Invoice => ({
  id: 1, tenantId: 1, supplierId: 1, supplierName: 's', invoiceNumber: 'A1', invoiceDate: '2026-01-01', dueDate: null,
  currency: 'EUR', netAmount: 100, vatAmount: 23, grossAmount: 123, status: 'SUBMITTED', notes: null,
  rejectionReason: null, createdBy: 1, approvedBy: null, version: 0, createdAt: '', updatedAt: '', ...o,
});

describe('approval workflow', () => {
  it('lets an approver approve within their limit', () => {
    expect(nextStatus(invoice({}), 'APPROVE', user({}))).toBe('APPROVED');
  });

  it('blocks approval above the approver limit', () => {
    expect(() => nextStatus(invoice({ grossAmount: 9000 }), 'APPROVE', user({ approvalLimit: 5000 }))).toThrow(/approval limit/);
  });

  it('enforces segregation of duties', () => {
    expect(() => nextStatus(invoice({ createdBy: 9 }), 'APPROVE', user({ id: 9 }))).toThrow(/Segregation of duties/);
  });

  it('does not let clerks approve', () => {
    expect(() => nextStatus(invoice({}), 'APPROVE', user({ role: 'CLERK', approvalLimit: 0 }))).toThrow(/Only approvers/);
  });

  it('rejects transitions from the wrong status', () => {
    expect(() => nextStatus(invoice({ status: 'DRAFT' }), 'APPROVE', user({}))).toThrow(/Cannot approve/);
    expect(() => nextStatus(invoice({ status: 'EXPORTED' }), 'REOPEN', user({}))).toThrow();
  });

  it('lists only the actions this user can take', () => {
    expect(availableActions(invoice({ status: 'DRAFT' }), user({ role: 'CLERK' }))).toEqual(['SUBMIT']);
    expect(availableActions(invoice({}), user({}))).toEqual(['APPROVE', 'REJECT']);
    expect(availableActions(invoice({ grossAmount: 9000 }), user({}))).toEqual(['REJECT']);
  });
});
