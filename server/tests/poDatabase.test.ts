import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';

async function resetTestDatabase() {
  await prisma.stockMovement.deleteMany();
  await prisma.goodsReceiptLine.deleteMany();
  await prisma.goodsReceipt.deleteMany();
  await prisma.pOActivityLog.deleteMany();
  await prisma.pOAttachment.deleteMany();
  await prisma.pOItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.vendor.deleteMany();
  await prisma.product.deleteMany();
  await prisma.companySettings.deleteMany();
  await prisma.poSequence.deleteMany();
  await prisma.inventoryItem.deleteMany();
  await prisma.reminder.deleteMany();
  await prisma.projectMember.deleteMany();
  await prisma.project.deleteMany();
  await prisma.user.deleteMany();
}

async function createAndLoginUser(opts: {
  name: string;
  email: string;
  password?: string;
  isAdmin?: boolean;
  hasPoAccess?: boolean;
  hasImsAccess?: boolean;
}) {
  const password = opts.password || 'SecretPass123!';
  const hashedPassword = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      name: opts.name,
      email: opts.email.toLowerCase(),
      password: hashedPassword,
      isAdmin: opts.isAdmin ?? false,
      hasPoAccess: opts.hasPoAccess ?? true,
      hasImsAccess: opts.hasImsAccess ?? true,
      mustChangePassword: false,
    },
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password });

  expect(loginRes.status).toBe(200);
  const cookie = loginRes.headers['set-cookie'];
  return { user, cookie };
}

describe('Phase 2 PO Database Persistence Tests', () => {
  beforeAll(async () => {
    const dbUrl = new URL(process.env.DATABASE_URL!);
    expect(dbUrl.pathname).toBe('/po_builder_test');
    await prisma.$connect();
  });

  beforeEach(async () => {
    await resetTestDatabase();
  });

  afterAll(async () => {
    await resetTestDatabase();
    await prisma.$disconnect();
  });

  it('denies access to PO, vendor, product, settings, and import APIs without hasPoAccess', async () => {
    const imsOnly = await createAndLoginUser({
      name: 'IMS Only',
      email: 'imsonly@test.local',
      hasPoAccess: false,
      hasImsAccess: true,
      isAdmin: false,
    });

    const endpoints = [
      { method: 'get' as const, path: '/api/vendors' },
      { method: 'get' as const, path: '/api/products' },
      { method: 'get' as const, path: '/api/purchase-orders' },
      { method: 'get' as const, path: '/api/settings' },
      { method: 'post' as const, path: '/api/import/local' },
    ];

    for (const ep of endpoints) {
      const res = await request(app)[ep.method](ep.path).set('Cookie', imsOnly.cookie).send({});
      expect(res.status).toBe(403);
    }
  });

  it('validates payloads, creates/updates POs with temp PO number and real user activity logs, and computes vendor totals', async () => {
    const buyer = await createAndLoginUser({
      name: 'PO Buyer',
      email: 'buyer@test.local',
      // Phase 6B: vendor/product masters are Admin/TL-editable
      isAdmin: true,
      hasPoAccess: true,
      hasImsAccess: false,
    });

    // Zod validation failure (empty items + blank vendorName)
    const badPoRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-04-01',
        dateOfSupply: '2026-04-10',
        vendorName: '',
        items: [],
      });
    expect(badPoRes.status).toBe(400);

    // Create vendor
    const vendorRes = await request(app)
      .post('/api/vendors')
      .set('Cookie', buyer.cookie)
      .send({
        name: 'Precision Motors Pvt Ltd',
        code: 'VEND-PM-01',
        email: 'sales@pm.local',
        state: 'Gujarat',
      });
    expect(vendorRes.status).toBe(201);
    const vendorId = vendorRes.body.data.id;

    // Create product
    const productRes = await request(app)
      .post('/api/products')
      .set('Cookie', buyer.cookie)
      .send({
        code: 'PROD-MTR-01',
        name: 'BLDC Thruster',
        unit: 'Pcs',
        standardRate: 1000,
        taxPercent: 18,
      });
    expect(productRes.status).toBe(201);
    const productId = productRes.body.data.id;

    // Create PO omitting poNumber -> server assigns TMP/PO/...
    const createPoRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-04-01',
        dateOfSupply: '2026-04-10',
        vendorId,
        vendorName: 'Precision Motors Pvt Ltd',
        vendorState: 'Gujarat',
        status: 'Draft',
        items: [
          {
            productId,
            srNo: 1,
            description: 'BLDC Thruster',
            qty: 2,
            unit: 'Pcs',
            rate: 1000,
            taxPercent: 18,
          },
        ],
      });
    expect(createPoRes.status).toBe(201);
    const po = createPoRes.body.data;
    expect(po.poNumber).toMatch(/^TMP\/PO\//);
    expect(po.grandTotal).toBe(2360); // 2000 + 18% GST
    expect(po.items).toHaveLength(1);
    expect(po.items[0].id).toBeTruthy();

    // Update PO -> double qty and move to Approved
    const updatePoRes = await request(app)
      .put(`/api/purchase-orders/${po.id}`)
      .set('Cookie', buyer.cookie)
      .send({
        status: 'Approved',
        items: [
          {
            productId,
            srNo: 1,
            description: 'BLDC Thruster',
            qty: 4,
            unit: 'Pcs',
            rate: 1000,
            taxPercent: 18,
          },
        ],
      });
    expect(updatePoRes.status).toBe(200);
    expect(updatePoRes.body.data.grandTotal).toBe(4720);
    expect(updatePoRes.body.data.status).toBe('Approved');

    // Verify vendor totals updated
    const vendorAfterUpdate = await request(app)
      .get(`/api/vendors/${vendorId}`)
      .set('Cookie', buyer.cookie);
    expect(vendorAfterUpdate.status).toBe(200);
    expect(vendorAfterUpdate.body.data.totalOrders).toBe(1);
    expect(vendorAfterUpdate.body.data.totalSpent).toBe(4720);

    // Verify activity logs cite real user (not System User)
    const logsRes = await request(app)
      .get('/api/purchase-orders/activity-logs')
      .set('Cookie', buyer.cookie);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.length).toBeGreaterThanOrEqual(2);
    for (const log of logsRes.body.data) {
      expect(log.actor).toBe('PO Buyer');
      expect(log.actorId).toBe(buyer.user.id);
    }
  });

  it('reverses vendor totalOrders and totalSpent when PO is cancelled or soft-deleted', async () => {
    const buyer = await createAndLoginUser({
      name: 'Totals User',
      email: 'totals@test.local',
      isAdmin: true,
      hasPoAccess: true,
    });

    const vendorRes = await request(app)
      .post('/api/vendors')
      .set('Cookie', buyer.cookie)
      .send({ name: 'Acme Cables', code: 'VEND-ACME-01' });
    const vendorId = vendorRes.body.data.id;

    const po1Res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-04-02',
        dateOfSupply: '2026-04-12',
        vendorId,
        vendorName: 'Acme Cables',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Cable A', qty: 1, unit: 'Mtr', rate: 1000, taxPercent: 18 }],
      });
    const po2Res = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-04-03',
        dateOfSupply: '2026-04-13',
        vendorId,
        vendorName: 'Acme Cables',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Cable B', qty: 2, unit: 'Mtr', rate: 1000, taxPercent: 18 }],
      });
    const po1Id = po1Res.body.data.id;
    const po2Id = po2Res.body.data.id;

    // 1180 + 2360 = 3540
    let vCheck = await request(app).get(`/api/vendors/${vendorId}`).set('Cookie', buyer.cookie);
    expect(vCheck.body.data.totalOrders).toBe(2);
    expect(vCheck.body.data.totalSpent).toBe(3540);

    // Cancel PO 1 -> reverses 1180, leaves 2360
    const cancelRes = await request(app)
      .patch(`/api/purchase-orders/${po1Id}/status`)
      .set('Cookie', buyer.cookie)
      .send({ status: 'Cancelled' });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('Cancelled');

    vCheck = await request(app).get(`/api/vendors/${vendorId}`).set('Cookie', buyer.cookie);
    expect(vCheck.body.data.totalOrders).toBe(1);
    expect(vCheck.body.data.totalSpent).toBe(2360);

    // Soft-delete PO 2 -> reverses 2360, leaves 0
    const delRes = await request(app)
      .delete(`/api/purchase-orders/${po2Id}`)
      .set('Cookie', buyer.cookie);
    expect(delRes.status).toBe(200);

    vCheck = await request(app).get(`/api/vendors/${vendorId}`).set('Cookie', buyer.cookie);
    expect(vCheck.body.data.totalOrders).toBe(0);
    expect(vCheck.body.data.totalSpent).toBe(0);

    const listRes = await request(app).get('/api/purchase-orders').set('Cookie', buyer.cookie);
    expect(listRes.body.data.map((p: any) => p.id)).not.toContain(po2Id);
  });

  it('imports legacy pf_* localStorage payload idempotently while preserving existing PO numbers', async () => {
    const buyer = await createAndLoginUser({
      name: 'Migrator',
      email: 'migrator@test.local',
      hasPoAccess: true,
    });

    const legacyPayload = {
      vendors: [
        {
          id: 'v-legacy-1',
          name: 'Ingenium Drives',
          code: 'VEND-ING-99',
          email: 'ing@test.local',
          state: 'Maharashtra',
        },
      ],
      products: [
        {
          id: 'p-legacy-1',
          code: 'PROD-OLD-1',
          name: 'Servo Controller',
          unit: 'Pcs',
          standardRate: 5000,
          taxPercent: 18,
        },
      ],
      purchaseOrders: [
        {
          id: 'po-legacy-1',
          poNumber: 'MIPL/PO/2025-26/MINIROV/002',
          poDate: '2026-01-30',
          dateOfSupply: '2026-02-24',
          vendorId: 'v-legacy-1',
          vendorName: 'Ingenium Drives',
          status: 'Approved',
          items: [
            {
              productId: 'p-legacy-1',
              srNo: 1,
              description: 'Servo Controller',
              qty: 1,
              unit: 'Pcs',
              rate: 5000,
              taxPercent: 18,
            },
          ],
        },
      ],
      reminders: [
        {
          id: 'rem-legacy-1',
          poNumber: 'MIPL/PO/2025-26/MINIROV/002',
          title: 'Follow up delivery',
          reminderDate: '2026-02-20',
          repeat: 'None',
          status: 'Pending',
        },
      ],
      settings: {
        companyName: 'MAHARSHI INDUSTRIES PVT. LTD.',
        jurisdictionCity: 'Ahmedabad',
      },
    };

    const firstImport = await request(app)
      .post('/api/import/local')
      .set('Cookie', buyer.cookie)
      .send(legacyPayload);
    expect(firstImport.status).toBe(200);
    expect(firstImport.body.data.imported).toEqual({
      vendors: 1,
      products: 1,
      purchaseOrders: 1,
      reminders: 1,
      settings: 1,
    });

    // Second run must be completely idempotent
    const secondImport = await request(app)
      .post('/api/import/local')
      .set('Cookie', buyer.cookie)
      .send(legacyPayload);
    expect(secondImport.status).toBe(200);
    expect(secondImport.body.data.imported).toEqual({
      vendors: 0,
      products: 0,
      purchaseOrders: 0,
      reminders: 0,
      settings: 0,
    });
    expect(secondImport.body.data.skipped).toEqual({
      vendors: 1,
      products: 1,
      purchaseOrders: 1,
      reminders: 1,
      settings: 1,
    });

    // Existing PO number preserved, single row in DB, vendor totals intact
    const posRes = await request(app).get('/api/purchase-orders').set('Cookie', buyer.cookie);
    expect(posRes.body.data).toHaveLength(1);
    expect(posRes.body.data[0].poNumber).toBe('MIPL/PO/2025-26/MINIROV/002');
    expect(posRes.body.data[0].grandTotal).toBe(5900);

    const vendorsRes = await request(app).get('/api/vendors').set('Cookie', buyer.cookie);
    expect(vendorsRes.body.data).toHaveLength(1);
    expect(vendorsRes.body.data[0].totalOrders).toBe(1);
    expect(vendorsRes.body.data[0].totalSpent).toBe(5900);
  });
});
