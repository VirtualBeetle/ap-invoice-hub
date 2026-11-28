import type { Invoice } from '../domain/types.js';

const cell = (v: string | number | null): string => {
  const s = v == null ? '' : String(v);
  // quote when needed, and neutralise spreadsheet formula injection (=, +, -, @ at the start)
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** CSV in the layout a finance / AP import would expect. */
export function toFinanceCsv(invoices: Invoice[]): string {
  const header = ['InvoiceId', 'Supplier', 'InvoiceNumber', 'InvoiceDate', 'DueDate', 'Currency', 'Net', 'VAT', 'Gross'];
  const rows = invoices.map((i) => [
    i.id, i.supplierName, i.invoiceNumber, i.invoiceDate, i.dueDate, i.currency,
    i.netAmount.toFixed(2), i.vatAmount.toFixed(2), i.grossAmount.toFixed(2),
  ].map(cell).join(','));
  return [header.join(','), ...rows].join('\r\n') + '\r\n';
}
