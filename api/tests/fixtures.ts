import { MemoryStore } from '../src/repo/memoryStore.js';

/** Same shape as migrations/002_seed.sql. */
export function seededStore() {
  return new MemoryStore({
    tenants: [
      { id: 1, code: 'WFS-IE', name: 'Group Fire Safety Ireland' },
      { id: 2, code: 'WSEC-UK', name: 'Group Security UK' },
    ],
    users: [
      { id: 1, tenantId: 1, name: 'Aoife (AP clerk)', role: 'CLERK', approvalLimit: 0 },
      { id: 2, tenantId: 1, name: 'Brian (Finance manager)', role: 'APPROVER', approvalLimit: 10000 },
      { id: 3, tenantId: 1, name: 'Ciara (Finance director)', role: 'ADMIN', approvalLimit: 250000 },
      { id: 4, tenantId: 2, name: 'Dev (AP clerk)', role: 'CLERK', approvalLimit: 0 },
      { id: 5, tenantId: 2, name: 'Emma (Approver)', role: 'APPROVER', approvalLimit: 5000 },
    ],
    suppliers: [
      { id: 1, tenantId: 1, name: 'Midlands Extinguisher Supplies Ltd', vatNumber: 'IE1234567T' },
      { id: 2, tenantId: 1, name: 'Shannon Alarm Components', vatNumber: 'IE7654321W' },
      { id: 4, tenantId: 2, name: 'Northern Cable & Wire', vatNumber: 'GB123456789' },
    ],
  });
}

export const as = (tenant: number, user: number) => ({ 'x-tenant-id': String(tenant), 'x-user-id': String(user) });

export const sampleInvoice = (overrides: Record<string, unknown> = {}) => ({
  supplierId: 1,
  invoiceNumber: 'MES-2041',
  invoiceDate: '2026-11-02',
  dueDate: '2026-12-02',
  currency: 'EUR',
  netAmount: 1000,
  vatAmount: 230,
  grossAmount: 1230,
  ...overrides,
});
