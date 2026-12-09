import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../src/index';
import { prisma } from '../src/config/db';
import { hashPassword } from '../src/models/User';

async function resetTestDatabase() {
  await prisma.auditLog.deleteMany();
  await prisma.lowStockEmailState.deleteMany();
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
  isAdmin?: boolean;
  hasPoAccess?: boolean;
  hasImsAccess?: boolean;
}) {
  const password = 'SecretPass123!';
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
  return { user, cookie: loginRes.headers['set-cookie'] };
}

describe('Phase 6B Vendor/Product Masters and Settings Tests', () => {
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

  it('vendor CRUD, deactivate hides from new-PO list, detail shows PO history and totals', async () => {
    const admin = await createAndLoginUser({
      name: 'Vendor Admin',
      email: 'vendor-admin@test.local',
      isAdmin: true,
    });

    const createRes = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Master Vendor',
        contactPerson: 'Patel',
        phone: '9999999999',
        email: 'vendor@example.com',
        address: 'Ahmedabad, Gujarat',
        state: 'Gujarat',
        gstin: '24AAACR8890P1Z1',
        pan: 'AAACR8890P',
        paymentTerms: '50% advance, balance on delivery',
      });
    expect(createRes.status).toBe(201);
    const vendor = createRes.body.data;
    expect(vendor.paymentTerms).toBe('50% advance, balance on delivery');
    expect(vendor.stateCode).toBe('24');

    // Search finds it
    const searchRes = await request(app)
      .get('/api/vendors?search=Master')
      .set('Cookie', admin.cookie);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.map((v: any) => v.id)).toContain(vendor.id);

    // Pagination meta when requested
    const paged = await request(app)
      .get('/api/vendors?page=1&limit=1')
      .set('Cookie', admin.cookie);
    expect(paged.body.pagination.total).toBeGreaterThanOrEqual(1);
    expect(paged.body.data).toHaveLength(1);

    // Create a PO against the vendor, then check detail history/totals
    const poRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: vendor.id,
        vendorName: vendor.name,
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Master Item', qty: 1, unit: 'Pcs', rate: 1000, taxPercent: 18 }],
      });
    expect(poRes.status).toBe(201);

    const detailRes = await request(app)
      .get(`/api/vendors/${vendor.id}`)
      .set('Cookie', admin.cookie);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.totalOrders).toBe(1);
    expect(detailRes.body.data.totalSpent).toBe(1180);
    expect(detailRes.body.data.purchaseOrders).toHaveLength(1);
    expect(detailRes.body.data.purchaseOrders[0].poNumber).toBe(poRes.body.data.poNumber);

    // Update works and is audited
    const updateRes = await request(app)
      .put(`/api/vendors/${vendor.id}`)
      .set('Cookie', admin.cookie)
      .send({ phone: '8888888888' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.phone).toBe('8888888888');
    expect(await prisma.auditLog.findFirst({ where: { action: 'VENDOR_UPDATED', entityId: vendor.id } })).toBeTruthy();

    // Deactivate: hidden from default list, visible via status=Inactive, old PO intact
    const deactivate = await request(app)
      .delete(`/api/vendors/${vendor.id}`)
      .set('Cookie', admin.cookie);
    expect(deactivate.status).toBe(200);
    expect(deactivate.body.data.status).toBe('Inactive');
    expect(await prisma.auditLog.findFirst({ where: { action: 'VENDOR_DEACTIVATED', entityId: vendor.id } })).toBeTruthy();

    const defaultList = await request(app).get('/api/vendors').set('Cookie', admin.cookie);
    expect(defaultList.body.data.map((v: any) => v.id)).not.toContain(vendor.id);

    const inactiveList = await request(app)
      .get('/api/vendors?status=Inactive')
      .set('Cookie', admin.cookie);
    expect(inactiveList.body.data.map((v: any) => v.id)).toContain(vendor.id);

    const oldPo = await request(app)
      .get(`/api/purchase-orders/${poRes.body.data.id}`)
      .set('Cookie', admin.cookie);
    expect(oldPo.status).toBe(200);
    expect(oldPo.body.data.vendorName).toBe('Master Vendor');

    // Inactive vendor blocked on a new PO
    const blocked = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: vendor.id,
        vendorName: vendor.name,
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [{ description: 'Blocked Item', qty: 1, unit: 'Pcs', rate: 100, taxPercent: 18 }],
      });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error).toMatch(/inactive/i);
  });

  it('viewer cannot edit vendors/products; TL can; duplicate GSTIN rejected', async () => {
    const admin = await createAndLoginUser({
      name: 'Perm Admin',
      email: 'perm-admin@test.local',
      isAdmin: true,
    });
    const viewer = await createAndLoginUser({
      name: 'Plain Viewer',
      email: 'plain-viewer@test.local',
    });
    const tl = await createAndLoginUser({
      name: 'Team Lead',
      email: 'team-lead@test.local',
    });

    const project = await prisma.project.create({
      data: { name: 'Perm Project', code: 'PERMP', createdBy: admin.user.id },
    });
    await prisma.projectMember.create({
      data: { projectId: project.id, userId: tl.user.id, role: 'TL' },
    });

    // Viewer reads fine but cannot create/edit/deactivate vendors or products
    expect((await request(app).get('/api/vendors').set('Cookie', viewer.cookie)).status).toBe(200);
    expect((await request(app)
      .post('/api/vendors')
      .set('Cookie', viewer.cookie)
      .send({ name: 'Viewer Vendor' })).status).toBe(403);
    expect((await request(app)
      .post('/api/products')
      .set('Cookie', viewer.cookie)
      .send({ name: 'Viewer Product' })).status).toBe(403);

    // TL can create
    const tlCreate = await request(app)
      .post('/api/vendors')
      .set('Cookie', tl.cookie)
      .send({ name: 'TL Vendor', gstin: '24AAACR8890P1Z1', state: 'Gujarat' });
    expect(tlCreate.status).toBe(201);

    expect((await request(app)
      .put(`/api/vendors/${tlCreate.body.data.id}`)
      .set('Cookie', viewer.cookie)
      .send({ phone: '123' })).status).toBe(403);

    // Duplicate GSTIN rejected on create and on update
    const dupCreate = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Duplicate GSTIN Vendor', gstin: '24AAACR8890P1Z1', state: 'Gujarat' });
    expect(dupCreate.status).toBe(409);

    const other = await prisma.vendor.create({
      data: { name: 'Other Vendor', code: 'OTHER-1', gstin: '27FSQPK8765M1ZI', state: 'Maharashtra', stateCode: '27', status: 'Active' },
    });
    const dupUpdate = await request(app)
      .put(`/api/vendors/${other.id}`)
      .set('Cookie', admin.cookie)
      .send({ gstin: '24AAACR8890P1Z1', state: 'Gujarat' });
    expect(dupUpdate.status).toBe(409);
  });

  it('data issues report lists missing/invalid state/GSTIN and duplicates (admin only, read-only)', async () => {
    const admin = await createAndLoginUser({
      name: 'Issues Admin',
      email: 'issues-admin@test.local',
      isAdmin: true,
    });
    const viewer = await createAndLoginUser({
      name: 'Issues Viewer',
      email: 'issues-viewer@test.local',
    });

    await prisma.vendor.createMany({
      data: [
        { name: 'No State Vendor', code: 'ISS-1', status: 'Active' },
        { name: 'Bad Gstin Vendor', code: 'ISS-2', gstin: 'BAD123', state: 'Gujarat', stateCode: '24', status: 'Active' },
        { name: 'Typo State Vendor', code: 'ISS-3', gstin: '24AAACR8890P1Z1', state: 'Gujrat', stateCode: '24', status: 'Active' },
        { name: 'Dup Gstin A', code: 'ISS-4', gstin: '27FSQPK8765M1ZI', state: 'Maharashtra', stateCode: '27', status: 'Active' },
        { name: 'Dup Gstin B', code: 'ISS-5', gstin: '27FSQPK8765M1ZI', state: 'Maharashtra', stateCode: '27', status: 'Active' },
        { name: 'Same Name Vendor', code: 'ISS-6', gstin: '29ABCDE1234F1Z5', state: 'Karnataka', stateCode: '29', status: 'Active' },
        { name: 'Same Name Vendor', code: 'ISS-7', gstin: '09AAAFN5544K1Z9', state: 'Uttar Pradesh', stateCode: '09', status: 'Active' },
      ],
    });

    const before = await prisma.vendor.count();

    const denied = await request(app)
      .get('/api/vendors/data-issues')
      .set('Cookie', viewer.cookie);
    expect(denied.status).toBe(403);

    const res = await request(app)
      .get('/api/vendors/data-issues')
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);

    const issueNames = res.body.data.missingOrInvalid.map((v: any) => v.name);
    expect(issueNames).toContain('No State Vendor');
    expect(issueNames).toContain('Bad Gstin Vendor');
    expect(issueNames).toContain('Typo State Vendor');

    const dupTypes = res.body.data.duplicates.map((d: any) => d.type);
    expect(dupTypes).toContain('gstin');
    expect(dupTypes).toContain('name');
    const gstinDup = res.body.data.duplicates.find((d: any) => d.type === 'gstin');
    expect(gstinDup.key).toBe('27FSQPK8765M1ZI');
    expect(gstinDup.vendors).toHaveLength(2);

    // Read-only: nothing was auto-changed
    expect(await prisma.vendor.count()).toBe(before);
  });

  it('product auto-fill values are stored on PO lines (incl. HSN)', async () => {
    const admin = await createAndLoginUser({
      name: 'Product Admin',
      email: 'product-admin@test.local',
      isAdmin: true,
    });

    // Invalid GST slab and HSN rejected
    expect((await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookie)
      .send({ name: 'Bad Slab', taxPercent: 7 })).status).toBe(400);
    expect((await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookie)
      .send({ name: 'Bad HSN', hsnCode: '12' })).status).toBe(400);

    const productRes = await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Thruster Unit',
        description: 'Brushless thruster T200',
        hsnCode: '8471',
        unit: 'Box',
        standardRate: 2500,
        taxPercent: 12,
      });
    expect(productRes.status).toBe(201);
    const product = productRes.body.data;
    expect(product.hsnCode).toBe('8471');
    expect(await prisma.auditLog.findFirst({ where: { action: 'PRODUCT_CREATED', entityId: product.id } })).toBeTruthy();

    const activeVendor = await prisma.vendor.create({
      data: { name: 'Product Vendor', code: 'PRODV', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });

    // Simulate the PO builder auto-fill from the picked product
    const poRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: activeVendor.id,
        vendorName: 'Product Vendor',
        vendorState: 'Gujarat',
        status: 'Approved',
        items: [
          {
            productId: product.id,
            description: 'Thruster Unit: Brushless thruster T200',
            hsnCode: product.hsnCode,
            qty: 2,
            unit: product.unit,
            rate: product.standardRate,
            taxPercent: product.taxPercent,
          },
        ],
      });
    expect(poRes.status).toBe(201);
    const line = poRes.body.data.items[0];
    expect(line.productId).toBe(product.id);
    expect(line.hsnCode).toBe('8471');
    expect(line.unit).toBe('Box');
    expect(line.taxPercent).toBe(12);
    expect(line.rate).toBe(2500);
    expect(line.description).toContain('Brushless thruster T200');
  });

  it('settings are admin-only, logo type/size validated, audit written, no secrets in settings API', async () => {
    const admin = await createAndLoginUser({
      name: 'Settings Admin2',
      email: 'settings-admin2@test.local',
      isAdmin: true,
    });
    const viewer = await createAndLoginUser({
      name: 'Settings Viewer',
      email: 'settings-viewer@test.local',
    });

    // Non-admin PUT rejected; GET still works for PO users (PDF rendering)
    expect((await request(app)
      .put('/api/settings')
      .set('Cookie', viewer.cookie)
      .send({ companyName: 'Hijacked Inc' })).status).toBe(403);

    const getRes = await request(app)
      .get('/api/settings')
      .set('Cookie', viewer.cookie);
    expect(getRes.status).toBe(200);
    expect(typeof getRes.body.data.emailConfigured).toBe('boolean');
    const serialized = JSON.stringify(getRes.body);
    expect(serialized).not.toContain('EMAIL_PASS');
    expect(serialized).not.toContain('emailPass');
    expect(serialized).not.toContain('SMTP_PASS');
    if (process.env.EMAIL_PASS) expect(serialized).not.toContain(process.env.EMAIL_PASS);
    if (process.env.SMTP_HOST) expect(serialized).not.toContain(process.env.SMTP_HOST);

    // Admin update bank details + terms, audited without account number in audit payload
    const putRes = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({
        bankName: 'HDFC Bank',
        bankAccountNumber: '50200012345678',
        bankIfscCode: 'HDFC0001234',
        defaultTerms: ['Payment within 30 days.'],
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.bankName).toBe('HDFC Bank');
    const settingsAudit = await prisma.auditLog.findFirst({
      where: { action: 'SETTINGS_UPDATED', entityType: 'CompanySettings' },
      orderBy: { createdAt: 'desc' },
    });
    expect(settingsAudit).toBeTruthy();
    expect(JSON.stringify(settingsAudit)).not.toContain('50200012345678');

    // Logo: wrong type rejected
    const txtRes = await request(app)
      .post('/api/settings/logo')
      .set('Cookie', admin.cookie)
      .attach('logo', Buffer.from('not an image'), { filename: 'logo.txt', contentType: 'text/plain' });
    expect(txtRes.status).toBe(400);

    // Logo: over 1 MB rejected
    const bigPng = Buffer.alloc(1024 * 1024 + 16);
    bigPng[0] = 0x89; bigPng[1] = 0x50; bigPng[2] = 0x4e; bigPng[3] = 0x47;
    const bigRes = await request(app)
      .post('/api/settings/logo')
      .set('Cookie', admin.cookie)
      .attach('logo', bigPng, { filename: 'logo.png', contentType: 'image/png' });
    expect(bigRes.status).toBe(400);
    expect(bigRes.body.error).toMatch(/1 MB/i);

    // Logo: non-admin rejected
    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=',
      'base64'
    );
    expect((await request(app)
      .post('/api/settings/logo')
      .set('Cookie', viewer.cookie)
      .attach('logo', tinyPng, { filename: 'logo.png', contentType: 'image/png' })).status).toBe(403);

    // Logo: PUT with http URL or SVG is rejected; only null is allowed via PUT
    const badHttpLogo = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ logoUrl: 'http://evil.example/logo.png' });
    expect(badHttpLogo.status).toBe(400);

    const badSvgDataPut = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ logoUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' });
    expect(badSvgDataPut.status).toBe(400);

    const svgUpload = await request(app)
      .post('/api/settings/logo')
      .set('Cookie', admin.cookie)
      .attach('logo', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), {
        filename: 'logo.svg',
        contentType: 'image/svg+xml',
      });
    expect(svgUpload.status).toBe(400);

    // Logo: valid PNG accepted; GET /api/settings returns hasLogo + /api/settings/logo
    const okRes = await request(app)
      .post('/api/settings/logo')
      .set('Cookie', admin.cookie)
      .attach('logo', tinyPng, { filename: 'logo.png', contentType: 'image/png' });
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.hasLogo).toBe(true);
    expect(okRes.body.data.logoUrl).toBe('/api/settings/logo');

    const getWithLogo = await request(app).get('/api/settings').set('Cookie', viewer.cookie);
    expect(getWithLogo.status).toBe(200);
    expect(getWithLogo.body.data.hasLogo).toBe(true);
    expect(getWithLogo.body.data.logoUrl).toBe('/api/settings/logo');

    const logoRes = await request(app).get('/api/settings/logo').set('Cookie', viewer.cookie);
    expect(logoRes.status).toBe(200);
    expect(logoRes.headers['content-type']).toMatch(/^image\/png/);
    expect(logoRes.headers['x-content-type-options']).toBe('nosniff');

    // DELETE /api/settings/logo: viewer forbidden, admin clears & audits
    expect((await request(app).delete('/api/settings/logo').set('Cookie', viewer.cookie)).status).toBe(403);
    const delRes = await request(app).delete('/api/settings/logo').set('Cookie', admin.cookie);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data.hasLogo).toBe(false);
    expect(delRes.body.data.logoUrl).toBeNull();
    expect((await request(app).get('/api/settings/logo').set('Cookie', viewer.cookie)).status).toBe(404);

    // PUT logoUrl: null is allowed to clear logo
    const clearPut = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ logoUrl: null });
    expect(clearPut.status).toBe(200);
    expect(clearPut.body.data.hasLogo).toBe(false);
    expect(clearPut.body.data.logoUrl).toBeNull();
  });

  it('fix 2: enforces active products on create/line edits and active vendor (by vendorId or GSTIN) on finalise, leaving old POs untouched', async () => {
    const admin = await createAndLoginUser({
      name: 'Fix2 Admin',
      email: 'fix2-enforce@test.local',
      isAdmin: true,
    });

    const activeProduct = await prisma.product.create({
      data: { code: 'F2-ACT', name: 'Active Sensor', unit: 'Pcs', standardRate: 500, taxPercent: 18, isActive: true },
    });
    const inactiveProduct = await prisma.product.create({
      data: { code: 'F2-INACT', name: 'Retired Cable', unit: 'Mtr', standardRate: 100, taxPercent: 18, isActive: false },
    });

    const activeVendor = await prisma.vendor.create({
      data: { name: 'Active Sup', code: 'F2-V-ACT', gstin: '24AAACR8890P1Z1', state: 'Gujarat', stateCode: '24', status: 'Active' },
    });
    const inactiveVendor = await prisma.vendor.create({
      data: { name: 'Inactive Sup', code: 'F2-V-INACT', gstin: '27FSQPK8765M1ZI', state: 'Maharashtra', stateCode: '27', status: 'Inactive' },
    });

    // 1. Create PO with inactive productId is rejected 400
    const badProdCreate = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorId: activeVendor.id,
        vendorName: activeVendor.name,
        status: 'Draft',
        items: [{ productId: inactiveProduct.id, description: 'Retired Cable', qty: 1, rate: 100, taxPercent: 18 }],
      });
    expect(badProdCreate.status).toBe(400);
    expect(badProdCreate.body.error).toMatch(/inactive/i);

    // 2. Create draft PO with active productId, then try adding/switching to inactive productId -> 400
    const draftRes = await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Typed Active Sup',
        vendorState: 'Gujarat',
        status: 'Draft',
        items: [{ productId: activeProduct.id, description: 'Active Sensor', qty: 2, rate: 500, taxPercent: 18 }],
      });
    expect(draftRes.status).toBe(201);
    const draft = draftRes.body.data;

    const addInactiveLine = await request(app)
      .put(`/api/purchase-orders/${draft.id}`)
      .set('Cookie', admin.cookie)
      .send({
        items: [
          { productId: activeProduct.id, description: 'Active Sensor', qty: 2, rate: 500, taxPercent: 18 },
          { productId: inactiveProduct.id, description: 'Retired Cable', qty: 1, rate: 100, taxPercent: 18 },
        ],
      });
    expect(addInactiveLine.status).toBe(400);
    expect(addInactiveLine.body.error).toMatch(/inactive/i);

    // 3. Finalise without vendorId & without matching active vendor GSTIN -> blocked 400
    const noVendorFinalise = await request(app)
      .put(`/api/purchase-orders/${draft.id}`)
      .set('Cookie', admin.cookie)
      .send({ status: 'Approved', vendorState: 'Gujarat' });
    expect(noVendorFinalise.status).toBe(400);

    // 4. Finalise without vendorId & with lowercase GSTIN of an INACTIVE vendor -> blocked 400
    const inactiveGstinFinalise = await request(app)
      .put(`/api/purchase-orders/${draft.id}`)
      .set('Cookie', admin.cookie)
      .send({ status: 'Approved', vendorGstNo: '27fsqpk8765m1zi', vendorState: 'Maharashtra' });
    expect(inactiveGstinFinalise.status).toBe(400);
    expect(inactiveGstinFinalise.body.error).toMatch(/inactive/i);

    // 5. Finalise without vendorId & with lowercase GSTIN of an ACTIVE vendor -> succeeds & links vendorId
    const okGstinFinalise = await request(app)
      .put(`/api/purchase-orders/${draft.id}`)
      .set('Cookie', admin.cookie)
      .send({ status: 'Approved', vendorGstNo: '24aaacr8890p1z1', vendorState: 'Gujarat' });
    expect(okGstinFinalise.status).toBe(200);
    expect(okGstinFinalise.body.data.vendorId).toBe(activeVendor.id);
    expect(okGstinFinalise.body.data.poNumber).toMatch(/^MIPL\/PO\//);

    // 6. Existing/old POs stay untouched even after product/vendor deactivation
    await prisma.product.update({ where: { id: activeProduct.id }, data: { isActive: false } });
    await prisma.vendor.update({ where: { id: activeVendor.id }, data: { status: 'Inactive' } });

    const legacyUnlinked = await prisma.purchaseOrder.create({
      data: {
        poNumber: 'MIPL/PO/2025-26/GEN/998',
        poDate: '2026-01-10',
        dateOfSupply: '2026-01-20',
        vendorName: 'Legacy Supplier',
        vendorState: 'Gujarat',
        subtotal: 500,
        taxRate: 18,
        taxAmount: 90,
        grandTotal: 590,
        status: 'Approved',
        createdById: admin.user.id,
        createdByName: admin.user.name,
        items: { create: [{ srNo: 1, productId: activeProduct.id, description: 'Old Line', qty: 1, unit: 'Pcs', rate: 500, taxPercent: 18, total: 500 }] },
      },
    });
    expect((await request(app).get(`/api/purchase-orders/${legacyUnlinked.id}`).set('Cookie', admin.cookie)).status).toBe(200);
    expect((await request(app).put(`/api/purchase-orders/${legacyUnlinked.id}`).set('Cookie', admin.cookie).send({ notes: 'Still works' })).status).toBe(200);
  });

  it('fix 3: audits product status/delete & rich vendor/product fields, enforces case-insensitive GSTIN dupes, PAN, email & PO-line HSN', async () => {
    const admin = await createAndLoginUser({
      name: 'Fix3 Admin',
      email: 'fix3-audit@test.local',
      isAdmin: true,
    });

    // PAN and email validation on vendor
    expect((await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Bad PAN Vendor', pan: 'BAD123' })).status).toBe(400);
    expect((await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Bad Email Vendor', email: 'not-an-email' })).status).toBe(400);

    // Seed legacy lowercase GSTIN vendor directly, then try creating/updating duplicate case-insensitively
    const legacyV = await prisma.vendor.create({
      data: {
        name: 'Lowercase Legacy Vendor',
        code: 'FIX3-LOW',
        gstin: '24aaacr8890p1z1',
        pan: 'AAACR8890P',
        state: 'Gujarat',
        stateCode: '24',
        contactPerson: 'Patel',
        phone: '9999999999',
        email: 'legacy@example.com',
        paymentTerms: 'Net 30',
        status: 'Active',
      },
    });
    const dupCaseCreate = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({ name: 'Dup Upper GSTIN', gstin: '24AAACR8890P1Z1', state: 'Gujarat' });
    expect(dupCaseCreate.status).toBe(409);

    // Vendor audits include paymentTerms, PAN, contact fields (no secrets)
    const vCreate = await request(app)
      .post('/api/vendors')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Rich Audit Vendor',
        gstin: '27FSQPK8765M1ZI',
        pan: 'fsqpk8765m',
        state: 'Maharashtra',
        contactPerson: 'Mehta',
        phone: '8888877777',
        email: 'mehta@example.com',
        address: 'Pune',
        paymentTerms: '100% on delivery',
      });
    expect(vCreate.status).toBe(201);
    expect(vCreate.body.data.pan).toBe('FSQPK8765M');
    const vAudit = await prisma.auditLog.findFirst({
      where: { action: 'VENDOR_CREATED', entityId: vCreate.body.data.id },
    });
    expect((vAudit?.after as any)?.paymentTerms).toBe('100% on delivery');
    expect((vAudit?.after as any)?.pan).toBe('FSQPK8765M');
    expect((vAudit?.after as any)?.contactPerson).toBe('Mehta');
    expect((vAudit?.after as any)?.email).toBe('mehta@example.com');
    expect((vAudit?.after as any)?.phone).toBe('8888877777');

    // Also case-insensitive duplicate on update
    const dupCaseUpdate = await request(app)
      .put(`/api/vendors/${vCreate.body.data.id}`)
      .set('Cookie', admin.cookie)
      .send({ gstin: '24AAACR8890P1Z1', state: 'Gujarat' });
    expect(dupCaseUpdate.status).toBe(409);
    expect(legacyV.id).toBeTruthy();

    // Product audits: rate, GST, unit, isActive on create, update, PATCH status, DELETE
    const pCreate = await request(app)
      .post('/api/products')
      .set('Cookie', admin.cookie)
      .send({ name: 'Audit Product', unit: 'Set', standardRate: 1200, taxPercent: 18, hsnCode: '8471' });
    expect(pCreate.status).toBe(201);
    const pId = pCreate.body.data.id;
    const pCreateAudit = await prisma.auditLog.findFirst({ where: { action: 'PRODUCT_CREATED', entityId: pId } });
    expect((pCreateAudit?.after as any)?.standardRate).toBe(1200);
    expect((pCreateAudit?.after as any)?.taxPercent).toBe(18);
    expect((pCreateAudit?.after as any)?.unit).toBe('Set');
    expect((pCreateAudit?.after as any)?.isActive).toBe(true);

    const pDeactivatePatch = await request(app)
      .patch(`/api/products/${pId}/status`)
      .set('Cookie', admin.cookie)
      .send({ isActive: false });
    expect(pDeactivatePatch.status).toBe(200);
    const patchAudit = await prisma.auditLog.findFirst({
      where: { action: 'PRODUCT_DEACTIVATED', entityId: pId },
      orderBy: { createdAt: 'desc' },
    });
    expect((patchAudit?.before as any)?.isActive).toBe(true);
    expect((patchAudit?.after as any)?.isActive).toBe(false);
    expect((patchAudit?.after as any)?.standardRate).toBe(1200);

    await request(app)
      .patch(`/api/products/${pId}/status`)
      .set('Cookie', admin.cookie)
      .send({ isActive: true });
    const pDelete = await request(app)
      .delete(`/api/products/${pId}`)
      .set('Cookie', admin.cookie);
    expect(pDelete.status).toBe(200);
    const deleteAudits = await prisma.auditLog.findMany({
      where: { action: 'PRODUCT_DEACTIVATED', entityId: pId },
    });
    expect(deleteAudits.length).toBeGreaterThanOrEqual(2);

    // PO-line HSN & email & PAN validation
    expect((await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Test V',
        vendorEmail: 'bad-email',
        items: [{ description: 'Item', qty: 1, rate: 100 }],
      })).status).toBe(400);

    expect((await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Test V',
        items: [{ description: 'Item', qty: 1, rate: 100, hsnCode: '12' }],
      })).status).toBe(400);

    expect((await request(app)
      .post('/api/purchase-orders')
      .set('Cookie', admin.cookie)
      .send({
        poDate: '2026-12-08',
        dateOfSupply: '2026-12-20',
        vendorName: 'Test V',
        panNo: 'INVALID',
        items: [{ description: 'Item', qty: 1, rate: 100, hsnCode: '' }],
      })).status).toBe(400);
  });

  it('fix 4: stores defaultPaymentTerms and defaultDeliveryTerms independently in settings', async () => {
    const admin = await createAndLoginUser({
      name: 'Fix 4 Admin',
      email: 'fix4-admin@test.com',
      isAdmin: true,
    });

    const initialGet = await request(app)
      .get('/api/settings')
      .set('Cookie', admin.cookie);
    expect(initialGet.status).toBe(200);
    expect(typeof initialGet.body.data.defaultPaymentTerms).toBe('string');
    expect(typeof initialGet.body.data.defaultDeliveryTerms).toBe('string');

    const putRes = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({
        defaultPaymentTerms: '100% within 30 days of GRN.',
        defaultDeliveryTerms: 'Deliver to Ahmedabad factory.\nInclude test report.',
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.defaultPaymentTerms).toBe('100% within 30 days of GRN.');
    expect(putRes.body.data.defaultDeliveryTerms).toBe(
      'Deliver to Ahmedabad factory.\nInclude test report.'
    );

    // Updating only payment terms preserves delivery terms independently
    const partialPut = await request(app)
      .put('/api/settings')
      .set('Cookie', admin.cookie)
      .send({ defaultPaymentTerms: '50% advance\n50% on delivery' });
    expect(partialPut.status).toBe(200);
    expect(partialPut.body.data.defaultPaymentTerms).toBe('50% advance\n50% on delivery');
    expect(partialPut.body.data.defaultDeliveryTerms).toBe(
      'Deliver to Ahmedabad factory.\nInclude test report.'
    );
  });
});
