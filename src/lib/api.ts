import type {
  AuthUser,
  Product,
  StockMovement,
  Supplier,
  UserRole,
  Workspace,
  WorkspaceInvite,
  WorkspaceType,
} from '../types/inventory';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(data?.error || 'Request failed. Please try again.', response.status);
  }
  return data as T;
}

export const api = {
  getAuthStatus: () => request<{ totalUsers: number }>('/api/users/status'),

  register: (payload: {
    username: string;
    fullName: string;
    password: string;
    accountType?: WorkspaceType;
    businessName?: string;
    inviteCode?: string;
  }) =>
    request<{ user: AuthUser; workspace: Workspace; token: string }>('/api/users/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { username: string; password: string }) =>
    request<{ user: AuthUser; workspace: Workspace; token: string }>('/api/users/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: (token: string) =>
    request<{ message: string }>('/api/users/logout', { method: 'POST' }, token),

  getWorkspaceMembers: (token: string) =>
    request<{ members: AuthUser[]; invites: WorkspaceInvite[] }>(
      '/api/workspace/members',
      {},
      token
    ),

  createWorkspaceMember: (
    token: string,
    payload: { username: string; fullName: string; password: string; role: UserRole }
  ) =>
    request<{ user: AuthUser }>(
      '/api/workspace/members',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  createWorkspaceInvite: (token: string, role: UserRole) =>
    request<WorkspaceInvite>(
      '/api/workspace/invites',
      { method: 'POST', body: JSON.stringify({ role }) },
      token
    ),

  deleteWorkspaceMember: (token: string, id: number) =>
    request<{ message: string }>(`/api/workspace/members/${id}`, { method: 'DELETE' }, token),

  getProducts: (token: string, params?: { search?: string; category?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.category && params.category !== 'ALL') query.set('category', params.category);
    const qs = query.toString();
    return request<Product[]>(`/api/products${qs ? `?${qs}` : ''}`, {}, token);
  },

  createProduct: (
    token: string,
    payload: {
      name: string;
      sku?: string;
      category: string;
      description: string;
      price: number;
      quantity: number;
      reorderLevel: number;
      supplierId: number | null;
    }
  ) =>
    request<Product>(
      '/api/products',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateProduct: (
    token: string,
    id: number,
    payload: {
      name: string;
      sku?: string;
      category: string;
      description: string;
      price: number;
      reorderLevel: number;
      supplierId: number | null;
    }
  ) =>
    request<Product>(
      `/api/products/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  deleteProduct: (token: string, id: number) =>
    request<{ message: string }>(`/api/products/${id}`, { method: 'DELETE' }, token),

  stockIn: (token: string, payload: { productId: number; quantity: number; note: string }) =>
    request<{ product: Product; movement: StockMovement }>(
      '/api/stock/in',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  stockOut: (token: string, payload: { productId: number; quantity: number; note: string }) =>
    request<{ product: Product; movement: StockMovement }>(
      '/api/stock/out',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  getStockHistory: (token: string, type?: 'ALL' | 'IN' | 'OUT') => {
    const qs = type && type !== 'ALL' ? `?type=${type}` : '';
    return request<StockMovement[]>(`/api/stock/history${qs}`, {}, token);
  },

  getSuppliers: (token: string) => request<Supplier[]>('/api/suppliers', {}, token),

  createSupplier: (
    token: string,
    payload: { name: string; contactName: string; email: string; phone: string; address: string }
  ) =>
    request<Supplier>(
      '/api/suppliers',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  updateSupplier: (
    token: string,
    id: number,
    payload: { name: string; contactName: string; email: string; phone: string; address: string }
  ) =>
    request<Supplier>(
      `/api/suppliers/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token
    ),

  deleteSupplier: (token: string, id: number) =>
    request<{ message: string }>(`/api/suppliers/${id}`, { method: 'DELETE' }, token),
};

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
