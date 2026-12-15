import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Express, NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  AuthUser,
  MovementType,
  Product,
  StockMovement,
  Supplier,
  UserRole,
  Workspace,
  WorkspaceInvite,
  WorkspaceType,
} from './src/types/inventory.ts';

interface StoredUser extends AuthUser {
  passwordHash: string;
  passwordSalt: string;
}

interface RevokedTokenEntry {
  jti: string;
  exp: number;
}

interface InventoryDatabase {
  nextWorkspaceId: number;
  nextInviteId: number;
  nextUserId: number;
  nextSupplierId: number;
  nextProductId: number;
  nextMovementId: number;
  workspaces: Workspace[];
  invites: WorkspaceInvite[];
  users: StoredUser[];
  suppliers: Supplier[];
  products: Product[];
  stockMovements: StockMovement[];
  revokedTokens: RevokedTokenEntry[];
}

interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  tokenJti?: string;
  tokenExp?: number;
}

const PORT = Number(process.env.PORT) || 3000;
const DEFAULT_DATA_FILE = path.resolve(process.cwd(), 'data', 'inventory.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

function createEmptyDatabase(): InventoryDatabase {
  return {
    nextWorkspaceId: 1,
    nextInviteId: 1,
    nextUserId: 1,
    nextSupplierId: 1,
    nextProductId: 1,
    nextMovementId: 1,
    workspaces: [],
    invites: [],
    users: [],
    suppliers: [],
    products: [],
    stockMovements: [],
    revokedTokens: [],
  };
}

function loadDatabase(dataFile: string): InventoryDatabase {
  const dir = path.dirname(dataFile);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(dataFile)) {
    const empty = createEmptyDatabase();
    fs.writeFileSync(dataFile, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  const raw = fs.readFileSync(dataFile, 'utf8');
  const parsed = JSON.parse(raw) as Partial<InventoryDatabase>;

  // Safely upgrade legacy single-tenant schema without exposing unowned records
  if (!Array.isArray(parsed.workspaces)) {
    const upgraded = createEmptyDatabase();
    fs.writeFileSync(dataFile, JSON.stringify(upgraded, null, 2), 'utf8');
    return upgraded;
  }

  return {
    nextWorkspaceId: parsed.nextWorkspaceId ?? 1,
    nextInviteId: parsed.nextInviteId ?? 1,
    nextUserId: parsed.nextUserId ?? 1,
    nextSupplierId: parsed.nextSupplierId ?? 1,
    nextProductId: parsed.nextProductId ?? 1,
    nextMovementId: parsed.nextMovementId ?? 1,
    workspaces: parsed.workspaces ?? [],
    invites: parsed.invites ?? [],
    users: parsed.users ?? [],
    suppliers: parsed.suppliers ?? [],
    products: parsed.products ?? [],
    stockMovements: parsed.stockMovements ?? [],
    revokedTokens: parsed.revokedTokens ?? [],
  };
}

function hashPassword(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sanitizeString(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function createInventoryApp(options?: { dataFile?: string }): Express {
  const dataFile = options?.dataFile || DEFAULT_DATA_FILE;
  const db: InventoryDatabase = loadDatabase(dataFile);

  const persistDatabase = (): void => {
    const dir = path.dirname(dataFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(dataFile, JSON.stringify(db, null, 2), 'utf8');
  };

  const createAuthToken = (user: AuthUser): string => {
    const jti = crypto.randomBytes(16).toString('hex');
    const payload = Buffer.from(
      JSON.stringify({
        jti,
        sub: user.id,
        workspaceId: user.workspaceId,
        role: user.role,
        exp: Date.now() + TOKEN_TTL_MS,
      })
    ).toString('base64url');
    const signature = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${signature}`;
  };

  const verifyAuthToken = (
    token: string
  ): { user: AuthUser; jti: string; exp: number } | null => {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, signature] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
        jti: string;
        sub: number;
        workspaceId: number;
        exp: number;
      };
      if (!parsed.exp || Date.now() > parsed.exp) return null;
      if (db.revokedTokens.some((r) => r.jti === parsed.jti)) return null;

      const found = db.users.find((u) => u.id === parsed.sub);
      if (!found || found.workspaceId !== parsed.workspaceId) return null;

      return {
        jti: parsed.jti,
        exp: parsed.exp,
        user: {
          id: found.id,
          username: found.username,
          fullName: found.fullName,
          role: found.role,
          workspaceId: found.workspaceId,
          createdAt: found.createdAt,
        },
      };
    } catch {
      return null;
    }
  };

  const toPublicUser = (user: StoredUser): AuthUser => ({
    id: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    workspaceId: user.workspaceId,
    createdAt: user.createdAt,
  });

  const requireAuth = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const verified = verifyAuthToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
      return;
    }
    req.user = verified.user;
    req.tokenJti = verified.jti;
    req.tokenExp = verified.exp;
    next();
  };

  const requireAdmin = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (req.user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Admin permission required for this operation.' });
      return;
    }
    next();
  };

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const appUrl = process.env.APP_URL;
    if (
      origin &&
      (origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:') ||
        (appUrl && origin === appUrl))
    ) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // Public status (does not expose any user or business records)
  app.get('/api/users/status', (_req, res) => {
    res.json({ totalUsers: db.users.length });
  });

  // User Registration: creates an isolated Personal or Business Workspace, or joins via Invite Code
  app.post('/api/users/register', (req, res) => {
    const username = sanitizeString(req.body?.username, 50);
    const fullName = sanitizeString(req.body?.fullName, 80) || username;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const inviteCode = sanitizeString(req.body?.inviteCode, 32).toUpperCase();
    const rawAccountType = sanitizeString(req.body?.accountType, 20).toUpperCase();
    const businessName = sanitizeString(req.body?.businessName, 120);

    if (username.length < 3) {
      res.status(400).json({ error: 'Username must be at least 3 characters.' });
      return;
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(username)) {
      res.status(400).json({
        error: 'Username may only contain letters, numbers, dots, underscores, or hyphens.',
      });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: `Username "${username}" is already registered.` });
      return;
    }

    const now = new Date().toISOString();
    const { hash, salt } = hashPassword(password);
    const userId = db.nextUserId++;

    let workspace: Workspace;
    let assignedRole: UserRole = 'ADMIN';

    if (inviteCode) {
      const invite = db.invites.find((i) => i.code === inviteCode && !i.used);
      if (!invite) {
        res.status(400).json({ error: 'Invalid or already used business invite code.' });
        return;
      }
      const targetWorkspace = db.workspaces.find((w) => w.id === invite.workspaceId);
      if (!targetWorkspace || targetWorkspace.type !== 'BUSINESS') {
        res.status(400).json({ error: 'Target business workspace is no longer available.' });
        return;
      }
      workspace = targetWorkspace;
      assignedRole = invite.role;
      invite.used = true;
    } else {
      const workspaceType: WorkspaceType =
        rawAccountType === 'BUSINESS' ? 'BUSINESS' : 'PERSONAL';

      if (workspaceType === 'BUSINESS' && !businessName) {
        res.status(400).json({ error: 'Business name is required for a business workspace.' });
        return;
      }

      workspace = {
        id: db.nextWorkspaceId++,
        name:
          workspaceType === 'BUSINESS'
            ? businessName
            : `${fullName}'s Personal Inventory`,
        type: workspaceType,
        ownerUserId: userId,
        createdAt: now,
      };
      db.workspaces.push(workspace);
    }

    const newUser: StoredUser = {
      id: userId,
      username,
      fullName,
      role: assignedRole,
      workspaceId: workspace.id,
      createdAt: now,
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(newUser);
    persistDatabase();

    const publicUser = toPublicUser(newUser);
    const token = createAuthToken(publicUser);
    res.status(201).json({ user: publicUser, workspace, token });
  });

  // User Login
  app.post('/api/users/login', (req, res) => {
    const username = sanitizeString(req.body?.username, 50);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const user = db.users.find((u) => u.username.toLowerCase() === username.toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    const workspace = db.workspaces.find((w) => w.id === user.workspaceId);
    if (!workspace) {
      res.status(403).json({ error: 'Workspace access is unavailable for this account.' });
      return;
    }

    const publicUser = toPublicUser(user);
    const token = createAuthToken(publicUser);
    res.json({ user: publicUser, workspace, token });
  });

  // Server-enforced Logout (revokes current token JTI)
  app.post('/api/users/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    const now = Date.now();
    db.revokedTokens = db.revokedTokens.filter((entry) => entry.exp > now);
    if (req.tokenJti && req.tokenExp) {
      db.revokedTokens.push({ jti: req.tokenJti, exp: req.tokenExp });
      persistDatabase();
    }
    res.json({ message: 'Signed out successfully.' });
  });

  app.get('/api/users/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspace = db.workspaces.find((w) => w.id === req.user!.workspaceId);
    res.json({ user: req.user, workspace });
  });

  // Workspace Members & Employee Invites (Business Admin only, scoped strictly to req.user.workspaceId)
  app.get('/api/workspace/members', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const members = db.users
      .filter((u) => u.workspaceId === workspaceId)
      .map(toPublicUser);
    const invites = db.invites
      .filter((i) => i.workspaceId === workspaceId && !i.used)
      .sort((a, b) => b.id - a.id);
    res.json({ members, invites });
  });

  app.post('/api/workspace/members', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const workspace = db.workspaces.find((w) => w.id === workspaceId);
    if (!workspace || workspace.type !== 'BUSINESS') {
      res.status(403).json({
        error: 'Only Business Workspaces can add team employees.',
      });
      return;
    }

    const username = sanitizeString(req.body?.username, 50);
    const fullName = sanitizeString(req.body?.fullName, 80) || username;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawRole = sanitizeString(req.body?.role, 20).toUpperCase();
    const role: UserRole = rawRole === 'ADMIN' ? 'ADMIN' : 'STAFF';

    if (username.length < 3 || !/^[a-zA-Z0-9_.-]+$/.test(username)) {
      res.status(400).json({ error: 'Valid username (3+ alphanumeric characters) is required.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (db.users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
      res.status(409).json({ error: `Username "${username}" is already registered.` });
      return;
    }

    const { hash, salt } = hashPassword(password);
    const employee: StoredUser = {
      id: db.nextUserId++,
      username,
      fullName,
      role,
      workspaceId,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };

    db.users.push(employee);
    persistDatabase();
    res.status(201).json({ user: toPublicUser(employee) });
  });

  app.post('/api/workspace/invites', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const workspace = db.workspaces.find((w) => w.id === workspaceId);
    if (!workspace || workspace.type !== 'BUSINESS') {
      res.status(403).json({
        error: 'Only Business Workspaces can generate employee invite codes.',
      });
      return;
    }

    const rawRole = sanitizeString(req.body?.role, 20).toUpperCase();
    const role: UserRole = rawRole === 'ADMIN' ? 'ADMIN' : 'STAFF';

    const invite: WorkspaceInvite = {
      id: db.nextInviteId++,
      workspaceId,
      code: crypto.randomBytes(4).toString('hex').toUpperCase(),
      role,
      createdBy: req.user!.username,
      used: false,
      createdAt: new Date().toISOString(),
    };

    db.invites.push(invite);
    persistDatabase();
    res.status(201).json(invite);
  });

  app.delete(
    '/api/workspace/members/:id',
    requireAuth,
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const targetId = Number(req.params.id);
      if (targetId === req.user!.id) {
        res.status(400).json({ error: 'You cannot remove your own account.' });
        return;
      }
      const index = db.users.findIndex((u) => u.id === targetId);
      if (index === -1) {
        res.status(404).json({ error: 'Team member not found.' });
        return;
      }
      if (db.users[index].workspaceId !== req.user!.workspaceId) {
        res.status(403).json({ error: 'Access denied: cannot manage members outside your business.' });
        return;
      }
      db.users.splice(index, 1);
      persistDatabase();
      res.json({ message: 'Team member removed.' });
    }
  );

  // Products: strictly isolated by req.user.workspaceId
  app.get('/api/products', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const search = sanitizeString(req.query.search, 100).toLowerCase();
    const category = sanitizeString(req.query.category, 60);

    let items = db.products.filter((p) => p.workspaceId === workspaceId);
    if (search) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          p.supplierName.toLowerCase().includes(search)
      );
    }
    if (category && category !== 'ALL') {
      items = items.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }
    items.sort((a, b) => b.id - a.id);
    res.json(items);
  });

  app.get('/api/products/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const product = db.products.find((p) => p.id === id);
    if (!product) {
      res.status(404).json({ error: `Product with ID ${id} not found.` });
      return;
    }
    if (product.workspaceId !== req.user!.workspaceId) {
      res.status(403).json({ error: 'Access denied: you do not have permission to view this product.' });
      return;
    }
    res.json(product);
  });

  app.post('/api/products', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const name = sanitizeString(req.body?.name, 120);
    const sku = sanitizeString(req.body?.sku, 40) || `SKU-${1000 + db.nextProductId}`;
    const category = sanitizeString(req.body?.category, 60);
    const description = sanitizeString(req.body?.description, 500);
    const price = Number(req.body?.price);
    const quantity = Number(req.body?.quantity);
    const reorderLevel = req.body?.reorderLevel !== undefined ? Number(req.body.reorderLevel) : 10;
    const supplierId = req.body?.supplierId ? Number(req.body.supplierId) : null;

    if (!name || !category) {
      res.status(400).json({ error: 'Product name and category are required.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Price must be a non-negative number.' });
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      res.status(400).json({ error: 'Initial quantity must be a non-negative integer.' });
      return;
    }
    if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
      res.status(400).json({ error: 'Reorder threshold must be a non-negative integer.' });
      return;
    }

    let supplierName = 'Unassigned';
    if (supplierId !== null) {
      const supplier = db.suppliers.find((s) => s.id === supplierId);
      if (!supplier) {
        res.status(400).json({ error: 'Selected supplier does not exist.' });
        return;
      }
      if (supplier.workspaceId !== workspaceId) {
        res.status(403).json({ error: 'Access denied: cannot link a supplier from another workspace.' });
        return;
      }
      supplierName = supplier.name;
    }

    const now = new Date().toISOString();
    const product: Product = {
      id: db.nextProductId++,
      workspaceId,
      createdByUserId: req.user!.id,
      name,
      sku,
      category,
      description,
      price: Number(price.toFixed(2)),
      quantity,
      reorderLevel,
      supplierId,
      supplierName,
      createdAt: now,
    };

    db.products.push(product);

    if (quantity > 0) {
      db.stockMovements.push({
        id: db.nextMovementId++,
        workspaceId,
        productId: product.id,
        productName: product.name,
        movementType: 'IN',
        quantity,
        previousQuantity: 0,
        newQuantity: quantity,
        note: 'Initial stock on product creation',
        performedBy: req.user!.username,
        performedByUserId: req.user!.id,
        createdAt: now,
      });
    }

    persistDatabase();
    res.status(201).json(product);
  });

  app.put('/api/products/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const id = Number(req.params.id);
    const index = db.products.findIndex((p) => p.id === id);
    if (index === -1) {
      res.status(404).json({ error: `Product with ID ${id} not found.` });
      return;
    }

    const existing = db.products[index];
    if (existing.workspaceId !== workspaceId) {
      res.status(403).json({ error: 'Access denied: you cannot modify another workspace’s product.' });
      return;
    }

    const name = sanitizeString(req.body?.name ?? existing.name, 120);
    const sku = sanitizeString(req.body?.sku ?? existing.sku, 40);
    const category = sanitizeString(req.body?.category ?? existing.category, 60);
    const description = sanitizeString(req.body?.description ?? existing.description, 500);
    const price = req.body?.price !== undefined ? Number(req.body.price) : existing.price;
    const reorderLevel =
      req.body?.reorderLevel !== undefined ? Number(req.body.reorderLevel) : existing.reorderLevel;
    const supplierId =
      req.body?.supplierId !== undefined
        ? req.body.supplierId
          ? Number(req.body.supplierId)
          : null
        : existing.supplierId;

    if (!name || !category) {
      res.status(400).json({ error: 'Product name and category are required.' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      res.status(400).json({ error: 'Price must be a non-negative number.' });
      return;
    }
    if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
      res.status(400).json({ error: 'Reorder threshold must be a non-negative integer.' });
      return;
    }

    let supplierName = 'Unassigned';
    if (supplierId !== null) {
      const supplier = db.suppliers.find((s) => s.id === supplierId);
      if (!supplier) {
        res.status(400).json({ error: 'Selected supplier does not exist.' });
        return;
      }
      if (supplier.workspaceId !== workspaceId) {
        res.status(403).json({ error: 'Access denied: cannot link a supplier from another workspace.' });
        return;
      }
      supplierName = supplier.name;
    }

    const updated: Product = {
      ...existing,
      workspaceId, // Enforce immutable workspace ownership
      name,
      sku,
      category,
      description,
      price: Number(price.toFixed(2)),
      reorderLevel,
      supplierId,
      supplierName,
    };

    db.products[index] = updated;
    persistDatabase();
    res.json(updated);
  });

  app.delete('/api/products/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const index = db.products.findIndex((p) => p.id === id);
    if (index === -1) {
      res.status(404).json({ error: `Product with ID ${id} not found.` });
      return;
    }
    if (db.products[index].workspaceId !== req.user!.workspaceId) {
      res.status(403).json({ error: 'Access denied: you cannot delete another workspace’s product.' });
      return;
    }
    db.products.splice(index, 1);
    persistDatabase();
    res.json({ message: 'Product deleted successfully.' });
  });

  // Stock In: authorized users inside the same workspace
  app.post('/api/stock/in', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const productId = Number(req.body?.productId);
    const quantity = Number(req.body?.quantity);
    const note = sanitizeString(req.body?.note, 200) || 'Restock entry';

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Please select a valid product.' });
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Stock-in quantity must be a positive integer greater than 0.' });
      return;
    }

    const product = db.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: `Product with ID ${productId} not found.` });
      return;
    }
    if (product.workspaceId !== workspaceId) {
      res.status(403).json({ error: 'Access denied: cannot modify stock for another workspace.' });
      return;
    }

    const previousQuantity = product.quantity;
    product.quantity += quantity;

    const movement: StockMovement = {
      id: db.nextMovementId++,
      workspaceId,
      productId: product.id,
      productName: product.name,
      movementType: 'IN',
      quantity,
      previousQuantity,
      newQuantity: product.quantity,
      note,
      performedBy: req.user!.username,
      performedByUserId: req.user!.id,
      createdAt: new Date().toISOString(),
    };

    db.stockMovements.push(movement);
    persistDatabase();

    res.status(201).json({ product, movement });
  });

  // Stock Out: authorized users inside the same workspace + negative stock protection
  app.post('/api/stock/out', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const productId = Number(req.body?.productId);
    const quantity = Number(req.body?.quantity);
    const note = sanitizeString(req.body?.note, 200) || 'Outbound dispatch';

    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Please select a valid product.' });
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Stock-out quantity must be a positive integer greater than 0.' });
      return;
    }

    const product = db.products.find((p) => p.id === productId);
    if (!product) {
      res.status(404).json({ error: `Product with ID ${productId} not found.` });
      return;
    }
    if (product.workspaceId !== workspaceId) {
      res.status(403).json({ error: 'Access denied: cannot modify stock for another workspace.' });
      return;
    }

    if (quantity > product.quantity) {
      res.status(400).json({
        error: `Insufficient stock. Available quantity: ${product.quantity}.`,
        availableQuantity: product.quantity,
      });
      return;
    }

    const previousQuantity = product.quantity;
    product.quantity -= quantity;

    const movement: StockMovement = {
      id: db.nextMovementId++,
      workspaceId,
      productId: product.id,
      productName: product.name,
      movementType: 'OUT',
      quantity,
      previousQuantity,
      newQuantity: product.quantity,
      note,
      performedBy: req.user!.username,
      performedByUserId: req.user!.id,
      createdAt: new Date().toISOString(),
    };

    db.stockMovements.push(movement);
    persistDatabase();

    res.status(201).json({ product, movement });
  });

  // Stock History: strictly scoped to req.user.workspaceId
  app.get('/api/stock/history', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const typeFilter = sanitizeString(req.query.type, 10).toUpperCase() as MovementType | '';
    let history = db.stockMovements.filter((m) => m.workspaceId === workspaceId);
    if (typeFilter === 'IN' || typeFilter === 'OUT') {
      history = history.filter((m) => m.movementType === typeFilter);
    }
    history.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(history);
  });

  // Suppliers: strictly scoped to req.user.workspaceId
  app.get('/api/suppliers', requireAuth, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const list = db.suppliers
      .filter((s) => s.workspaceId === workspaceId)
      .sort((a, b) => b.id - a.id);
    res.json(list);
  });

  app.post('/api/suppliers', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const name = sanitizeString(req.body?.name, 120);
    const contactName = sanitizeString(req.body?.contactName, 80);
    const email = sanitizeString(req.body?.email, 120);
    const phone = sanitizeString(req.body?.phone, 40);
    const address = sanitizeString(req.body?.address, 220);

    if (!name || !contactName || !email) {
      res.status(400).json({ error: 'Supplier name, contact name, and email are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid supplier email address.' });
      return;
    }

    const supplier: Supplier = {
      id: db.nextSupplierId++,
      workspaceId,
      name,
      contactName,
      email,
      phone,
      address,
      createdAt: new Date().toISOString(),
    };

    db.suppliers.push(supplier);
    persistDatabase();
    res.status(201).json(supplier);
  });

  app.put('/api/suppliers/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const id = Number(req.params.id);
    const index = db.suppliers.findIndex((s) => s.id === id);
    if (index === -1) {
      res.status(404).json({ error: `Supplier with ID ${id} not found.` });
      return;
    }

    const existing = db.suppliers[index];
    if (existing.workspaceId !== workspaceId) {
      res.status(403).json({ error: 'Access denied: you cannot update another workspace’s supplier.' });
      return;
    }

    const name = sanitizeString(req.body?.name ?? existing.name, 120);
    const contactName = sanitizeString(req.body?.contactName ?? existing.contactName, 80);
    const email = sanitizeString(req.body?.email ?? existing.email, 120);
    const phone = sanitizeString(req.body?.phone ?? existing.phone, 40);
    const address = sanitizeString(req.body?.address ?? existing.address, 220);

    if (!name || !contactName || !email) {
      res.status(400).json({ error: 'Supplier name, contact name, and email are required.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please provide a valid supplier email address.' });
      return;
    }

    const updated: Supplier = {
      ...existing,
      workspaceId,
      name,
      contactName,
      email,
      phone,
      address,
    };

    db.suppliers[index] = updated;
    db.products.forEach((p) => {
      if (p.supplierId === id && p.workspaceId === workspaceId) {
        p.supplierName = updated.name;
      }
    });

    persistDatabase();
    res.json(updated);
  });

  app.delete('/api/suppliers/:id', requireAuth, requireAdmin, (req: AuthenticatedRequest, res) => {
    const workspaceId = req.user!.workspaceId;
    const id = Number(req.params.id);
    const index = db.suppliers.findIndex((s) => s.id === id);
    if (index === -1) {
      res.status(404).json({ error: `Supplier with ID ${id} not found.` });
      return;
    }
    if (db.suppliers[index].workspaceId !== workspaceId) {
      res.status(403).json({ error: 'Access denied: you cannot delete another workspace’s supplier.' });
      return;
    }

    const linkedProducts = db.products.filter(
      (p) => p.supplierId === id && p.workspaceId === workspaceId
    ).length;
    if (linkedProducts > 0) {
      res.status(409).json({
        error: `Cannot delete supplier because ${linkedProducts} product(s) are assigned to it. Reassign those products first.`,
      });
      return;
    }

    db.suppliers.splice(index, 1);
    persistDatabase();
    res.json({ message: 'Supplier deleted successfully.' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  return app;
}

async function startServer() {
  const app = createInventoryApp();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Inventory Management System server running on http://0.0.0.0:${PORT}`);
  });
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  startServer();
}
