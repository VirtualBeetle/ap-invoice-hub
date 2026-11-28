import { describe, expect, it } from 'vitest';
import type { Invoice } from '../src/domain/types.js';
import { toFinanceCsv } from '../src/export/csv.js';

describe('finance CSV export', () => {
  it('quotes fields and neutralises formula injection', () => {
    const csv = toFinanceCsv([{
      id: 7, supplierName: 'Smith, Jones & Co', invoiceNumber: '=HYPERLINK("x")', invoiceDate: '2026-11-01', dueDate: null,
      currency: 'EUR', netAmount: 10, vatAmount: 2.3, grossAmount: 12.3,
    } as Invoice]);
    expect(csv).toContain('"Smith, Jones & Co"');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('10.00,2.30,12.30');
  });
});
