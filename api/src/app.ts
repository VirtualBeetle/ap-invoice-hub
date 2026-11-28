import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { extractInvoice } from './ai/extractor.js';
import { AppError, badRequest } from './domain/errors.js';
import { InvoiceService } from './domain/invoiceService.js';
import { actionSchema, extractRequestSchema, invoiceInputSchema, supplierInputSchema, updateInvoiceSchema } from './domain/schemas.js';
import type { InvoiceStatus } from './domain/types.js';
import { toFinanceCsv } from './export/csv.js';
import { actorOf, resolveActor } from './middleware/actor.js';
import type { Store } from './repo/store.js';

const STATUSES: InvoiceStatus[] = ['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'EXPORTED'];

function idParam(req: Request): number {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw badRequest('Invalid id');
  return id;
}

export function createApp(store: Store) {
  const app = express();
  const invoices = new InvoiceService(store);

  app.use(cors({ origin: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',') }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });

  // Public: lets the demo UI offer a company + user picker.
  app.get('/api/directory', async (_req, res) => {
    const tenants = await store.listTenants();
    res.json(await Promise.all(tenants.map(async (t) => ({ ...t, users: await store.listUsers(t.id) }))));
  });

  const api = express.Router();
  api.use(resolveActor(store));

  api.get('/me', (req, res) => { res.json(actorOf(req)); });

  api.get('/suppliers', async (req, res) => { res.json(await store.listSuppliers(actorOf(req).tenant.id)); });
  api.post('/suppliers', async (req, res) => {
    const actor = actorOf(req);
    const input = supplierInputSchema.parse(req.body);
    res.status(201).json(await store.createSupplier(actor.tenant.id, input.name, input.vatNumber ?? null));
  });

  api.get('/invoices', async (req, res) => {
    const status = typeof req.query.status === 'string' ? (req.query.status.toUpperCase() as InvoiceStatus) : undefined;
    if (status && !STATUSES.includes(status)) throw badRequest('Unknown status');
    res.json(await invoices.list(actorOf(req), status));
  });
  api.get('/invoices/:id', async (req, res) => { res.json(await invoices.get(actorOf(req), idParam(req))); });
  api.get('/invoices/:id/audit', async (req, res) => {
    const actor = actorOf(req);
    await invoices.get(actor, idParam(req)); // 404 if it is not this tenant's invoice
    res.json(await store.listAudit(actor.tenant.id, idParam(req)));
  });
  api.post('/invoices', async (req, res) => {
    res.status(201).json(await invoices.create(actorOf(req), invoiceInputSchema.parse(req.body)));
  });
  api.put('/invoices/:id', async (req, res) => {
    const { version, data } = updateInvoiceSchema.parse(req.body);
    res.json(await invoices.update(actorOf(req), idParam(req), version, data));
  });
  api.post('/invoices/:id/actions', async (req, res) => {
    const { action, version, reason } = actionSchema.parse(req.body);
    res.json(await invoices.act(actorOf(req), idParam(req), version, action, reason));
  });
  api.post('/exports', async (req, res) => {
    const exported = await invoices.exportApproved(actorOf(req));
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ap-export-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(toFinanceCsv(exported));
  });
  api.post('/ai/extract', async (req, res) => {
    const actor = actorOf(req);
    const { text } = extractRequestSchema.parse(req.body);
    res.json(await extractInvoice(text, await store.listSuppliers(actor.tenant.id)));
  });

  app.use('/api', api);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) {
      res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; ') });
      return;
    }
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Unexpected error' });
  });

  return app;
}
