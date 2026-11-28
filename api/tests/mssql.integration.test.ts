import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { migrate } from '../src/db/migrate.js';
import { closePool, getPool } from '../src/db/pool.js';
import { MssqlStore } from '../src/repo/mssqlStore.js';
import { as, sampleInvoice } from './fixtures.js';

/** Runs against a real SQL Server (started by CI or docker compose). */
let app: ReturnType<typeof createApp>;
const number = `IT-${Date.now()}`;

beforeAll(async () => {
  await migrate();
  await migrate(); // second run must be a no-op
  app = createApp(new MssqlStore(await getPool()));
}, 60_000);

afterAll(async () => {
  await closePool();
});

describe('SQL Server integration', () => {
  it('loads the seeded companies and users', async () => {
    const res = await request(app).get('/api/directory');
    expect(res.body).toHaveLength(2);
    expect(res.body[0].users.length).toBeGreaterThan(0);
  });

  it('runs create -> submit -> approve -> export with an audit trail', async () => {
    const created = await request(app).post('/api/invoices').set(as(1, 1)).send(sampleInvoice({ invoiceNumber: number }));
    expect(created.status).toBe(201);
    expect(created.body.supplierName).toBe('Midlands Extinguisher Supplies Ltd');
    expect(created.body.grossAmount).toBe(1230);

    const sub = await request(app).post(`/api/invoices/${created.body.id}/actions`).set(as(1, 1)).send({ action: 'SUBMIT', version: created.body.version });
    expect(sub.body.status).toBe('SUBMITTED');
    const appr = await request(app).post(`/api/invoices/${created.body.id}/actions`).set(as(1, 2)).send({ action: 'APPROVE', version: sub.body.version });
    expect(appr.body.status).toBe('APPROVED');

    const csv = await request(app).post('/api/exports').set(as(1, 2));
    expect(csv.text).toContain(number);

    const audit = await request(app).get(`/api/invoices/${created.body.id}/audit`).set(as(1, 1));
    expect(audit.body.map((a: { action: string }) => a.action)).toEqual(['CREATED', 'SUBMIT', 'APPROVE', 'EXPORT']);
  });

  it('enforces duplicates and tenant isolation in the database', async () => {
    const dup = await request(app).post('/api/invoices').set(as(1, 1)).send(sampleInvoice({ invoiceNumber: number }));
    expect(dup.status).toBe(409);
    const list = await request(app).get('/api/invoices').set(as(2, 4));
    expect(list.body.find((i: { invoiceNumber: string }) => i.invoiceNumber === number)).toBeUndefined();
  });

  it('rolls back the change when the audit insert fails', async () => {
    const store = new MssqlStore(await getPool());
    const before = (await store.listInvoices(1)).length;
    await expect(store.inTransaction(async (tx) => {
      await tx.createInvoice(1, { ...sampleInvoice({ invoiceNumber: `${number}-RB` }), currency: 'EUR' } as never, 1);
      await tx.addAudit({ tenantId: 1, entity: 'INVOICE', entityId: 1, action: 'X', userId: 999999, details: null }); // FK violation
    })).rejects.toThrow();
    expect((await store.listInvoices(1)).length).toBe(before);
  });
});
