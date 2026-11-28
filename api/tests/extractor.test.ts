import { afterEach, describe, expect, it, vi } from 'vitest';
import { extractInvoice, parseWithRules, redact } from '../src/ai/extractor.js';
import type { Supplier } from '../src/domain/types.js';

const suppliers: Supplier[] = [
  { id: 1, tenantId: 1, name: 'Midlands Extinguisher Supplies Ltd', vatNumber: 'IE1234567T' },
  { id: 2, tenantId: 1, name: 'Shannon Alarm Components', vatNumber: 'IE7654321W' },
];

const sample = `Midlands Extinguisher Supplies Ltd
VAT No: IE1234567T
INVOICE
Invoice No: MES-2041
Invoice Date: 02/11/2026
Due Date: 02/12/2026
20 x CO2 extinguisher service   1,000.00
Sub-total: €1,000.00
VAT @ 23%: €230.00
Total due: €1,230.00
Pay to IBAN IE29 AIBK 9311 5212 3456 78`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('invoice extraction', () => {
  it('redacts bank details before anything else happens', () => {
    expect(redact(sample)).not.toContain('AIBK');
    expect(redact('card 4111 1111 1111 1111')).toContain('[NUMBER REDACTED]');
  });

  it('parses a typical Irish invoice with the rule-based parser', () => {
    const r = parseWithRules(sample);
    expect(r).toMatchObject({
      invoiceNumber: 'MES-2041', invoiceDate: '2026-11-02', dueDate: '2026-12-02', currency: 'EUR',
      netAmount: 1000, vatAmount: 230, grossAmount: 1230, supplierVatNumber: 'IE1234567T',
    });
  });

  it('matches the supplier and returns no warnings when everything checks out', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const result = await extractInvoice(sample, suppliers);
    expect(result.source).toBe('rules');
    expect(result.fields.supplierId).toBe(1);
    expect(result.warnings).toEqual([]);
  });

  it('flags totals that do not add up', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', '');
    const result = await extractInvoice(sample.replace('Total due: €1,230.00', 'Total due: €1,300.00'), suppliers);
    expect(result.warnings.join(' ')).toMatch(/does not equal/);
  });

  it('validates the model reply and sends only redacted text', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      content: [{ type: 'text', text: '{"supplierName":"Shannon Alarm Components","supplierVatNumber":null,"invoiceNumber":"SAC-77","invoiceDate":"2026-10-01","dueDate":null,"currency":"EUR","netAmount":100,"vatAmount":23,"grossAmount":123}' }],
    }), { status: 200 }));
    const result = await extractInvoice(sample, suppliers, fetchMock as unknown as typeof fetch);
    expect(result.source).toBe('claude');
    expect(result.fields.supplierId).toBe(2);
    const sentBody = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string;
    expect(sentBody).not.toContain('AIBK');
  });

  it('falls back to rules when the model reply is not valid', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'Sure! Here it is: not json' }] })));
    const result = await extractInvoice(sample, suppliers, fetchMock as unknown as typeof fetch);
    expect(result.source).toBe('rules');
    expect(result.warnings[0]).toMatch(/AI extraction unavailable/);
    expect(result.fields.invoiceNumber).toBe('MES-2041');
  });
});
