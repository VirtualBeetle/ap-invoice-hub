import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { as, sampleInvoice, seededStore } from './fixtures.js';

let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp(seededStore());
});

async function createInvoice(overrides = {}) {
  const res = await request(app).post('/api/invoices').set(as(1, 1)).send(sampleInvoice(overrides));
  expect(res.status).toBe(201);
  return res.body;
}

describe('invoices API', () => {
  it('requires a known tenant and user', async () => {
    expect((await request(app).get('/api/invoices')).status).toBe(401);
    expect((await request(app).get('/api/invoices').set(as(1, 4))).status).toBe(403); // user 4 belongs to tenant 2
  });

  it('creates a draft and records it in the audit log', async () => {
    const inv = await createInvoice();
    expect(inv.status).toBe('DRAFT');
    expect(inv.actions).toEqual(['SUBMIT']);
    const audit = await request(app).get(`/api/invoices/${inv.id}/audit`).set(as(1, 1));
    expect(audit.body.map((a: { action: string }) => a.action)).toEqual(['CREATED']);
  });

  it('validates input, including net + VAT = gross', async () => {
    const res = await request(app).post('/api/invoices').set(as(1, 1)).send(sampleInvoice({ grossAmount: 999 }));
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/grossAmount/);
  });

  it('blocks duplicate supplier invoices', async () => {
    await createInvoice();
    const res = await request(app).post('/api/invoices').set(as(1, 1)).send(sampleInvoice({ invoiceNumber: 'mes-2041' }));
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/duplicate/i);
  });

  it('keeps tenants isolated', async () => {
    const inv = await createInvoice();
    expect((await request(app).get(`/api/invoices/${inv.id}`).set(as(2, 4))).status).toBe(404);
    expect((await request(app).get('/api/invoices').set(as(2, 4))).body).toEqual([]);
    // tenant 2 cannot use tenant 1's supplier
    const res = await request(app).post('/api/invoices').set(as(2, 4)).send(sampleInvoice({ supplierId: 1 }));
    expect(res.status).toBe(400);
  });

  it('runs the full workflow with segregation of duties and approval limits', async () => {
    let inv = await createInvoice({ netAmount: 10000, vatAmount: 2300, grossAmount: 12300 });
    inv = (await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 1)).send({ action: 'SUBMIT', version: inv.version })).body;
    expect(inv.status).toBe('SUBMITTED');

    // Brian's limit is 10,000: too low
    const tooHigh = await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 2)).send({ action: 'APPROVE', version: inv.version });
    expect(tooHigh.status).toBe(403);

    // Ciara (limit 250,000) approves
    const approved = await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 3)).send({ action: 'APPROVE', version: inv.version });
    expect(approved.status).toBe(200);
    expect(approved.body.approvedBy).toBe(3);

    // export to CSV marks it EXPORTED
    const csv = await request(app).post('/api/exports').set(as(1, 3));
    expect(csv.status).toBe(200);
    expect(csv.text).toContain('MES-2041');
    const after = await request(app).get(`/api/invoices/${inv.id}`).set(as(1, 3));
    expect(after.body.status).toBe('EXPORTED');

    const audit = await request(app).get(`/api/invoices/${inv.id}/audit`).set(as(1, 1));
    expect(audit.body.map((a: { action: string }) => a.action)).toEqual(['CREATED', 'SUBMIT', 'APPROVE', 'EXPORT']);
  });

  it('stops the creator approving their own invoice', async () => {
    const created = await request(app).post('/api/invoices').set(as(1, 2)).send(sampleInvoice());
    const submitted = (await request(app).post(`/api/invoices/${created.body.id}/actions`).set(as(1, 2)).send({ action: 'SUBMIT', version: 0 })).body;
    const res = await request(app).post(`/api/invoices/${submitted.id}/actions`).set(as(1, 2)).send({ action: 'APPROVE', version: submitted.version });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/Segregation of duties/);
  });

  it('requires a reason to reject, and allows reopening', async () => {
    const inv = await createInvoice();
    const sub = (await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 1)).send({ action: 'SUBMIT', version: 0 })).body;
    expect((await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 2)).send({ action: 'REJECT', version: sub.version })).status).toBe(400);
    const rej = (await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 2)).send({ action: 'REJECT', version: sub.version, reason: 'Wrong PO' })).body;
    expect(rej.status).toBe('REJECTED');
    expect(rej.rejectionReason).toBe('Wrong PO');
    const reopened = (await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 1)).send({ action: 'REOPEN', version: rej.version })).body;
    expect(reopened.status).toBe('DRAFT');
  });

  it('rejects stale edits (optimistic concurrency)', async () => {
    const inv = await createInvoice();
    const first = await request(app).put(`/api/invoices/${inv.id}`).set(as(1, 1)).send({ version: 0, data: sampleInvoice({ notes: 'first' }) });
    expect(first.status).toBe(200);
    const second = await request(app).put(`/api/invoices/${inv.id}`).set(as(1, 1)).send({ version: 0, data: sampleInvoice({ notes: 'second' }) });
    expect(second.status).toBe(409);
  });

  it('does not allow editing after submission', async () => {
    const inv = await createInvoice();
    const sub = (await request(app).post(`/api/invoices/${inv.id}/actions`).set(as(1, 1)).send({ action: 'SUBMIT', version: 0 })).body;
    const res = await request(app).put(`/api/invoices/${inv.id}`).set(as(1, 1)).send({ version: sub.version, data: sampleInvoice() });
    expect(res.status).toBe(409);
  });

  it('does not let clerks export', async () => {
    expect((await request(app).post('/api/exports').set(as(1, 1))).status).toBe(403);
  });
});
