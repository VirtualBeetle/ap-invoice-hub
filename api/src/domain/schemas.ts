import { z } from 'zod';

const money = z.number().finite().min(0).max(10_000_000);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD');

export const invoiceInputSchema = z
  .object({
    supplierId: z.number().int().positive(),
    invoiceNumber: z.string().trim().min(1).max(50),
    invoiceDate: isoDate,
    dueDate: isoDate.nullable().optional(),
    currency: z.string().length(3).toUpperCase().default('EUR'),
    netAmount: money,
    vatAmount: money,
    grossAmount: money,
    notes: z.string().max(1000).nullable().optional(),
  })
  .refine((v) => Math.abs(v.netAmount + v.vatAmount - v.grossAmount) < 0.01, {
    message: 'grossAmount must equal netAmount + vatAmount',
    path: ['grossAmount'],
  })
  .refine((v) => !v.dueDate || v.dueDate >= v.invoiceDate, {
    message: 'dueDate cannot be before invoiceDate',
    path: ['dueDate'],
  });

export type InvoiceInput = z.infer<typeof invoiceInputSchema>;

export const updateInvoiceSchema = z.object({
  version: z.number().int().nonnegative(),
  data: invoiceInputSchema,
});

export const actionSchema = z.object({
  action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'REOPEN', 'EXPORT']),
  version: z.number().int().nonnegative(),
  reason: z.string().trim().max(500).optional(),
});

export const extractRequestSchema = z.object({
  text: z.string().min(10).max(20_000),
});

export const supplierInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  vatNumber: z.string().trim().max(30).nullable().optional(),
});
