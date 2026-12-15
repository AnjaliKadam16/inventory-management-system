export type UserRole = 'ADMIN' | 'STAFF';
export type WorkspaceType = 'PERSONAL' | 'BUSINESS';

export interface Workspace {
  id: number;
  name: string;
  type: WorkspaceType;
  ownerUserId: number;
  createdAt: string;
}

export interface WorkspaceInvite {
  id: number;
  workspaceId: number;
  code: string;
  role: UserRole;
  createdBy: string;
  used: boolean;
  createdAt: string;
}

export interface AuthUser {
  id: number;
  username: string;
  fullName: string;
  role: UserRole;
  workspaceId: number;
  createdAt: string;
}

export interface Supplier {
  id: number;
  workspaceId: number;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  address: string;
  createdAt: string;
}

export interface Product {
  id: number;
  workspaceId: number;
  createdByUserId: number;
  name: string;
  sku: string;
  category: string;
  description: string;
  price: number;
  quantity: number;
  reorderLevel: number;
  supplierId: number | null;
  supplierName: string;
  createdAt: string;
}

export type MovementType = 'IN' | 'OUT';

export interface StockMovement {
  id: number;
  workspaceId: number;
  productId: number;
  productName: string;
  movementType: MovementType;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  note: string;
  performedBy: string;
  performedByUserId: number;
  createdAt: string;
}

export type AppTab = 'dashboard' | 'products' | 'stock' | 'suppliers' | 'reports';
