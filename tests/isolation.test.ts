import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { createInventoryApp } from '../server.ts';

let server: http.Server;
let baseUrl: string;
let tempDir: string;

async function jsonFetch(
  route: string,
  options: { method?: string; token?: string; body?: unknown } = {}
) {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  const response = await fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'inventory-isolation-test-'));
  const dataFile = path.join(tempDir, 'inventory.json');
  const app = createInventoryApp({ dataFile });

  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('Multi-user workspace isolation, role checks, parameter tampering, and logout revocation', async () => {
  // 1. Unauthenticated requests must return 401
  const unauthProducts = await jsonFetch('/api/products');
  assert.equal(unauthProducts.status, 401);

  const unauthHistory = await jsonFetch('/api/stock/history');
  assert.equal(unauthHistory.status, 401);

  // 2. Register User A (Personal Workspace) and User B (Business Workspace)
  const regA = await jsonFetch('/api/users/register', {
    method: 'POST',
    body: {
      username: 'user_alpha',
      fullName: 'Alpha Owner',
      password: 'password123',
      accountType: 'PERSONAL',
    },
  });
  assert.equal(regA.status, 201);
  assert.equal(regA.data.user.role, 'ADMIN');
  assert.equal(regA.data.workspace.type, 'PERSONAL');
  assert.equal(regA.data.user.passwordHash, undefined);

  const regB = await jsonFetch('/api/users/register', {
    method: 'POST',
    body: {
      username: 'user_beta',
      fullName: 'Beta Admin',
      password: 'password123',
      accountType: 'BUSINESS',
      businessName: 'Beta Logistics LLC',
    },
  });
  assert.equal(regB.status, 201);
  assert.equal(regB.data.user.role, 'ADMIN');
  assert.equal(regB.data.workspace.type, 'BUSINESS');
  assert.notEqual(regA.data.workspace.id, regB.data.workspace.id);

  const tokenA: string = regA.data.token;
  const tokenB: string = regB.data.token;

  // Both workspaces must start completely empty (0 seeded/leaked products)
  const listA0 = await jsonFetch('/api/products', { token: tokenA });
  const listB0 = await jsonFetch('/api/products', { token: tokenB });
  assert.equal(listA0.data.length, 0);
  assert.equal(listB0.data.length, 0);

  // 3. Create supplier & product in Workspace A and Workspace B
  const supA = await jsonFetch('/api/suppliers', {
    method: 'POST',
    token: tokenA,
    body: { name: 'Alpha Vendor', contactName: 'Amy', email: 'amy@alpha.example', phone: '111', address: 'A St' },
  });
  assert.equal(supA.status, 201);

  const prodA = await jsonFetch('/api/products', {
    method: 'POST',
    token: tokenA,
    body: {
      name: 'Alpha Private Item',
      category: 'Electronics',
      description: 'Private to A',
      price: 50,
      quantity: 10,
      reorderLevel: 3,
      supplierId: supA.data.id,
    },
  });
  assert.equal(prodA.status, 201);

  const supB = await jsonFetch('/api/suppliers', {
    method: 'POST',
    token: tokenB,
    body: { name: 'Beta Vendor', contactName: 'Bob', email: 'bob@beta.example', phone: '222', address: 'B St' },
  });
  assert.equal(supB.status, 201);

  const prodB = await jsonFetch('/api/products', {
    method: 'POST',
    token: tokenB,
    body: {
      name: 'Beta Confidential Item',
      category: 'Hardware',
      description: 'Private to B',
      price: 120,
      quantity: 12,
      reorderLevel: 4,
      supplierId: supB.data.id,
    },
  });
  assert.equal(prodB.status, 201);

  // 4. Verify User A cannot view or modify User B's products, stock, suppliers, or history
  const listA1 = await jsonFetch(`/api/products?workspaceId=${regB.data.workspace.id}`, { token: tokenA });
  assert.equal(listA1.status, 200);
  assert.equal(listA1.data.length, 1);
  assert.equal(listA1.data[0].id, prodA.data.id);

  const getBFromA = await jsonFetch(`/api/products/${prodB.data.id}`, { token: tokenA });
  assert.equal(getBFromA.status, 403);

  const putBFromA = await jsonFetch(`/api/products/${prodB.data.id}`, {
    method: 'PUT',
    token: tokenA,
    body: { name: 'Hacked Name', category: 'Hardware', price: 1 },
  });
  assert.equal(putBFromA.status, 403);

  const delBFromA = await jsonFetch(`/api/products/${prodB.data.id}`, {
    method: 'DELETE',
    token: tokenA,
  });
  assert.equal(delBFromA.status, 403);

  const stockOutBFromA = await jsonFetch('/api/stock/out', {
    method: 'POST',
    token: tokenA,
    body: { productId: prodB.data.id, quantity: 5, note: 'Unauthorized tamper' },
  });
  assert.equal(stockOutBFromA.status, 403);

  const delSupBFromA = await jsonFetch(`/api/suppliers/${supB.data.id}`, {
    method: 'DELETE',
    token: tokenA,
  });
  assert.equal(delSupBFromA.status, 403);

  // Parameter tampering on POST /api/products must not place item into Workspace B
  const tamperCreate = await jsonFetch('/api/products', {
    method: 'POST',
    token: tokenA,
    body: {
      workspaceId: regB.data.workspace.id,
      createdByUserId: regB.data.user.id,
      name: 'Tamper Check Item',
      category: 'Misc',
      price: 10,
      quantity: 2,
    },
  });
  assert.equal(tamperCreate.status, 201);
  assert.equal(tamperCreate.data.workspaceId, regA.data.workspace.id);

  // 5. Business Workspace B invites a STAFF employee
  const inviteRes = await jsonFetch('/api/workspace/invites', {
    method: 'POST',
    token: tokenB,
    body: { role: 'STAFF' },
  });
  assert.equal(inviteRes.status, 201);

  const staffJoin = await jsonFetch('/api/users/register', {
    method: 'POST',
    body: {
      username: 'staff_beta',
      fullName: 'Beta Employee',
      password: 'password123',
      inviteCode: inviteRes.data.code,
    },
  });
  assert.equal(staffJoin.status, 201);
  assert.equal(staffJoin.data.user.role, 'STAFF');
  assert.equal(staffJoin.data.user.workspaceId, regB.data.workspace.id);

  const staffToken: string = staffJoin.data.token;

  // Staff sees Business B products, can stock-out valid qty, cannot exceed stock, cannot access A, cannot run Admin actions
  const staffProducts = await jsonFetch('/api/products', { token: staffToken });
  assert.equal(staffProducts.status, 200);
  assert.equal(staffProducts.data.length, 1);
  assert.equal(staffProducts.data[0].id, prodB.data.id);

  const staffCreateProd = await jsonFetch('/api/products', {
    method: 'POST',
    token: staffToken,
    body: { name: 'Forbidden', category: 'Misc', price: 5, quantity: 1 },
  });
  assert.equal(staffCreateProd.status, 403);

  const staffAccessA = await jsonFetch(`/api/products/${prodA.data.id}`, { token: staffToken });
  assert.equal(staffAccessA.status, 403);

  const staffStockOutOk = await jsonFetch('/api/stock/out', {
    method: 'POST',
    token: staffToken,
    body: { productId: prodB.data.id, quantity: 2, note: 'Order #10' },
  });
  assert.equal(staffStockOutOk.status, 201);
  assert.equal(staffStockOutOk.data.product.quantity, 10);

  const staffStockOutOver = await jsonFetch('/api/stock/out', {
    method: 'POST',
    token: staffToken,
    body: { productId: prodB.data.id, quantity: 15, note: 'Too many' },
  });
  assert.equal(staffStockOutOver.status, 400);
  assert.equal(staffStockOutOver.data.error, 'Insufficient stock. Available quantity: 10.');

  // 6. Logout revokes token immediately
  const logoutRes = await jsonFetch('/api/users/logout', { method: 'POST', token: tokenA });
  assert.equal(logoutRes.status, 200);

  const reusedToken = await jsonFetch('/api/products', { token: tokenA });
  assert.equal(reusedToken.status, 401);
});
