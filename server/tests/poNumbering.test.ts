import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';
import {
  formatPoNumber,
  getIndianFiscalYear,
  normalizeProjectCode,
  parsePoNumber,
} from '../src/services/poNumberService';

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

async function createAndLoginUser() {
  const password = 'SecretPass123!';
  const hashedPassword = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      name: 'Numbering Tester',
      email: 'numbering@test.local',
      password: hashedPassword,
      isAdmin: false,
      hasPoAccess: true,
      hasImsAccess: true,
      mustChangePassword: false,
    },
  });

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: user.email, password });
  expect(loginRes.status).toBe(200);
  return { user, cookie: loginRes.headers['set-cookie'] };
}

describe('Phase 3 PO Numbering Service Tests', () => {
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

  it('computes Indian financial year accurately across IST boundary edges', () => {
    // 15 Feb 2027 -> 2026-27
    expect(getIndianFiscalYear('2027-02-15')).toBe('2026-27');
    expect(getIndianFiscalYear(new Date('2027-02-15T10:00:00+05:30'))).toBe('2026-27');

    // 31 Mar 2027 23:59:59 IST (18:29:59 UTC) -> 2026-27
    expect(getIndianFiscalYear(new Date('2027-03-31T23:59:59+05:30'))).toBe('2026-27');
    expect(getIndianFiscalYear(new Date('2027-03-31T18:29:59.000Z'))).toBe('2026-27');

    // 1 Apr 2027 00:00:00 IST (still 31 Mar 18:30:00 UTC) -> 2027-28
    expect(getIndianFiscalYear(new Date('2027-04-01T00:00:00+05:30'))).toBe('2027-28');
    expect(getIndianFiscalYear(new Date('2027-03-31T18:30:00.000Z'))).toBe('2027-28');
    expect(getIndianFiscalYear('2027-04-01')).toBe('2027-28');
  });

  it('formats and parses PO numbers and normalizes project codes consistently', () => {
    expect(normalizeProjectCode(undefined)).toBe('GEN');
    expect(normalizeProjectCode('   ')).toBe('GEN');
    expect(normalizeProjectCode('mini rov')).toBe('MINI-ROV');

    expect(formatPoNumber({ fiscalYear: '2026-27', projectCode: null, seq: 7 })).toBe(
      'MIPL/PO/2026-27/GEN/007'
    );
    expect(formatPoNumber({ fiscalYear: '2026-27', projectCode: 'MINIROV', seq: 1234 })).toBe(
      'MIPL/PO/2026-27/MINIROV/1234'
    );

    expect(parsePoNumber('MIPL/PO/2026-27/GEN/007')).toEqual({
      prefix: 'MIPL/PO',
      fiscalYear: '2026-27',
      projectCode: 'GEN',
      seq: 7,
    });
    expect(parsePoNumber('TMP/PO/2026-27/99112')).toBeNull();
    expect(parsePoNumber('MIPL/PO/2026-29/GEN/001')).toBeNull();
    expect(parsePoNumber('LEGACY-PO-99')).toBeNull();
  });

  it('keeps TMP/PO for drafts, assigns MIPL/PO only on finalise, separates GEN vs project codes, and never reuses cancelled/deleted numbers', async () => {
    const buyer = await createAndLoginUser();
    const fy = getIndianFiscalYear(new Date());

    const project = await prisma.project.create({
      data: {
        name: 'Mini ROV',
        code: 'MINIROV',
        createdBy: buyer.user.id,
      },
    });

    const vendor = await prisma.vendor.create({
      data: { name: 'Test Vendor', code: 'NUM-V1', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    // 1. Draft keeps TMP/PO/... even if browser tries passing a fake real PO number
    const draftRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poNumber: 'MIPL/PO/2026-27/GEN/999',
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-18',
        vendorId: vendor.id,
        vendorName: 'Test Vendor',
        vendorState: 'Gujarat',
        status: 'Draft',
        items: [{ description: 'Hull Frame', qty: 1, rate: 1000, taxPercent: 18 }],
      });
    expect(draftRes.status).toBe(201);
    const draftPo = draftRes.body.data;
    expect(draftPo.poNumber).toMatch(/^TMP\/PO\//);
    expect(draftPo.projectCode).toBe('GEN');

    // Editing draft while remaining Draft keeps same TMP/PO/...
    const editDraftRes = await request(app)
      .put(`/api/purchase-orders/${draftPo.id}`)
      .set('Cookie', buyer.cookie)
      .send({
        poNumber: 'MIPL/PO/2026-27/GEN/888',
        vendorName: 'Test Vendor Updated',
        vendorState: 'Gujarat',
        status: 'Draft',
      });
    expect(editDraftRes.status).toBe(200);
    expect(editDraftRes.body.data.poNumber).toBe(draftPo.poNumber);

    // 2. First finalise of existing draft assigns MIPL/PO/<FY>/GEN/001
    const finaliseRes = await request(app)
      .put(`/api/purchase-orders/${draftPo.id}`)
      .set('Cookie', buyer.cookie)
      .send({ status: 'Approved' });
    expect(finaliseRes.status).toBe(200);
    expect(finaliseRes.body.data.poNumber).toBe(`MIPL/PO/${fy}/GEN/001`);

    // Re-editing already-finalised PO preserves MIPL/PO/<FY>/GEN/001
    const reEditRes = await request(app)
      .put(`/api/purchase-orders/${draftPo.id}`)
      .set('Cookie', buyer.cookie)
      .send({ vendorName: 'Test Vendor Final', status: 'Sent' });
    expect(reEditRes.status).toBe(200);
    expect(reEditRes.body.data.poNumber).toBe(`MIPL/PO/${fy}/GEN/001`);

    // Cancel + soft-delete GEN/001 -> next GEN PO must get 002 (never reuse 001)
    await request(app)
      .patch(`/api/purchase-orders/${draftPo.id}/status`)
      .set('Cookie', buyer.cookie)
      .send({ status: 'Cancelled' });
    await request(app)
      .delete(`/api/purchase-orders/${draftPo.id}`)
      .set('Cookie', buyer.cookie);

    const secondGenRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-18',
        vendorId: vendor.id,
        vendorName: 'Test Vendor 2',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Thruster', qty: 1, rate: 2000, taxPercent: 18 }],
      });
    expect(secondGenRes.status).toBe(201);
    expect(secondGenRes.body.data.poNumber).toBe(`MIPL/PO/${fy}/GEN/002`);

    // 3. Project PO uses separate counter -> MIPL/PO/<FY>/MINIROV/001
    const projectPoRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-18',
        projectId: project.id,
        vendorId: vendor.id,
        vendorName: 'Project Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Tether Cable', qty: 1, rate: 3000, taxPercent: 18 }],
      });
    expect(projectPoRes.status).toBe(201);
    expect(projectPoRes.body.data.poNumber).toBe(`MIPL/PO/${fy}/MINIROV/001`);
    expect(projectPoRes.body.data.projectId).toBe(project.id);
    expect(projectPoRes.body.data.projectCode).toBe('MINIROV');
  });

  it('preserves imported PO numbers and bumps matching FY+CODE counter past imported sequence', async () => {
    const buyer = await createAndLoginUser();
    const fy = getIndianFiscalYear(new Date());

    const importedMatchingNumber = `MIPL/PO/${fy}/GEN/007`;
    const importedLegacyNumber = 'MIPL/OLD/2024/003';

    const importRes = await request(app)
      .post('/api/import/local')
      .set('Cookie', buyer.cookie)
      .send({
        purchaseOrders: [
          {
            poNumber: importedMatchingNumber,
            poDate: '2026-11-01',
            dateOfSupply: '2026-11-10',
            vendorName: 'Imported Vendor A',
            status: 'Approved',
            items: [{ description: 'Old Sensor', qty: 1, rate: 1500, taxPercent: 18 }],
          },
          {
            poNumber: importedLegacyNumber,
            poDate: '2024-06-01',
            dateOfSupply: '2024-06-15',
            vendorName: 'Imported Vendor B',
            status: 'Completed',
            items: [{ description: 'Legacy Kit', qty: 1, rate: 2500, taxPercent: 18 }],
          },
        ],
      });
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.imported.purchaseOrders).toBe(2);

    // Imported PO numbers stay untouched
    const listRes = await request(app).get('/api/purchase-orders').set('Cookie', buyer.cookie);
    const numbers = listRes.body.data.map((p: any) => p.poNumber);
    expect(numbers).toContain(importedMatchingNumber);
    expect(numbers).toContain(importedLegacyNumber);

    // Next finalised GEN PO skips past 007 -> 008
    const newVendor = await prisma.vendor.create({
      data: { name: 'New Vendor', code: 'NUM-NEWV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });
    const nextRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', buyer.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-18',
        vendorId: newVendor.id,
        vendorName: 'New Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Post-import Item', qty: 1, rate: 500, taxPercent: 18 }],
      });
    expect(nextRes.status).toBe(201);
    expect(nextRes.body.data.poNumber).toBe(`MIPL/PO/${fy}/GEN/008`);
  });

  it('assigns 20 unique sequential PO numbers under 20 concurrent finalisations', async () => {
    const buyer = await createAndLoginUser();
    const fy = getIndianFiscalYear(new Date());
    const concVendor = await prisma.vendor.create({
      data: { name: 'Concurrent Vendor', code: 'NUM-CONCV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    const responses = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        request(app)
          .post('/api/purchase-orders')
          .set('Cookie', buyer.cookie)
          .send({
            poDate: '2026-12-08',
            dateOfSupply: '2026-12-18',
            projectCode: 'CONCUR',
            vendorId: concVendor.id,
            vendorName: `Concurrent Vendor ${i + 1}`,
            vendorState: 'Gujarat',
            status: 'Approved',
            items: [{ description: `Batch Item ${i + 1}`, qty: 1, rate: 100 + i, taxPercent: 18 }],
          })
      )
    );

    for (const res of responses) {
      expect(res.status).toBe(201);
    }

    const assignedNumbers = responses.map((res) => res.body.data.poNumber as string);
    expect(new Set(assignedNumbers).size).toBe(20);

    const expectedNumbers = Array.from({ length: 20 }, (_, idx) =>
      formatPoNumber({ fiscalYear: fy, projectCode: 'CONCUR', seq: idx + 1 })
    );
    expect(assignedNumbers.sort()).toEqual(expectedNumbers.sort());
  });
});
