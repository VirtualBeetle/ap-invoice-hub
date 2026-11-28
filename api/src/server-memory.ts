/**
 * Runs the API with the in-memory store and demo data, so the app can be tried
 * without SQL Server: npm run dev:memory. Data resets on restart.
 */
import { createApp } from './app.js';
import { InvoiceService } from './domain/invoiceService.js';
import type { Actor } from './domain/types.js';
import { MemoryStore } from './repo/memoryStore.js';

const store = new MemoryStore({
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
    { id: 3, tenantId: 1, name: 'Athlone Van Hire', vatNumber: 'IE5550001K' },
    { id: 4, tenantId: 2, name: 'Northern Cable & Wire', vatNumber: 'GB123456789' },
    { id: 5, tenantId: 2, name: 'Leeds Sprinkler Parts', vatNumber: 'GB987654321' },
  ],
});

async function seedInvoices() {
  const svc = new InvoiceService(store);
  const actor = async (t: number, u: number): Promise<Actor> => ({ tenant: (await store.getTenant(t))!, user: (await store.getUser(t, u))! });
  const aoife = await actor(1, 1);
  const brian = await actor(1, 2);
  const inv = (supplierId: number, invoiceNumber: string, invoiceDate: string, net: number) => ({
    supplierId, invoiceNumber, invoiceDate, dueDate: null, currency: 'EUR', netAmount: net,
    vatAmount: Math.round(net * 23) / 100, grossAmount: Math.round(net * 123) / 100, notes: null,
  });
  await svc.create(aoife, inv(3, 'AVH-5521', '2026-11-12', 640));
  const a = await svc.create(aoife, inv(2, 'SAC-0917', '2026-11-08', 2150));
  await svc.act(aoife, a.id, a.version, 'SUBMIT');
  const b = await svc.create(aoife, inv(1, 'MES-1988', '2026-10-21', 14800));
  await svc.act(aoife, b.id, b.version, 'SUBMIT');
  const c = await svc.create(aoife, inv(2, 'SAC-0874', '2026-10-15', 780));
  const cs = await svc.act(aoife, c.id, c.version, 'SUBMIT');
  await svc.act(brian, c.id, cs.version, 'APPROVE');
  const d = await svc.create(aoife, inv(3, 'AVH-5402', '2026-10-02', 410));
  const ds = await svc.act(aoife, d.id, d.version, 'SUBMIT');
  await svc.act(brian, d.id, ds.version, 'REJECT', 'Van was returned early; credit note expected');
}

const port = Number(process.env.PORT ?? 3000);
seedInvoices().then(() => {
  createApp(store).listen(port, () => console.log(`API (in-memory demo data) on http://localhost:${port}`));
});
