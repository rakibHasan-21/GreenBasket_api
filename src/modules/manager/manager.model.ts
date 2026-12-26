import { ObjectId } from "mongodb";
import type { Product } from "../products/products.model.js";
import { productCollection } from "../products/products.model.js";

export const getManagerProducts = async (storeId: string) => {
  return await productCollection.find({ storeId }).toArray();
};

export interface ManagerBestSellingProduct {
  productId: string;
  name: string;
  totalQuantity: number;
  totalRevenue: number;
}

// Store Manager Overview Statistics
export interface ManagerOverview {
  totalProducts: number;
  availableProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  totalSales: number;
  bestSellingProducts: ManagerBestSellingProduct[];
}

export interface ManagerOverviewApiResponse {
  success: boolean;
  message: string;
  data?: ManagerOverview;
}

export interface SalesDocument {
  _id: null;
  total: number;
}

// The store assigned to a manager (resolved from the manager user document
// or the stores collection)
export interface ManagerStore {
  storeId?: string;
  storeName?: string;
}

// Shape of a manager user document (better-auth "user" collection).
// `storeId` is assigned by the admin to link the manager to their store.
export interface ManagerUserDoc {
  _id?: ObjectId;
  id?: string;
  role?: string;
  storeId?: string | ObjectId;
  storeName?: string;
}

// Product fields a manager is allowed to edit
export interface ProductUpdateInput {
  name?: string;
  description?: string;
  image?: string[];
  category?: string;
  unit?: string;
  price?: number;
  discountPrice?: number;
  discountPercentage?: number;
  isAvailable?: boolean;
  isFeatured?: boolean;
  isActive?: boolean;
  stock?: number;
}

// Validated payload for creating a product. `storeName` is entered
// manually by the manager and is saved with the product exactly as
// provided - no assigned-store requirement.
export interface ProductCreateInput {
  name: string;
  description: string;
  image: string[];
  storeName: string;
  category: string;
  unit: string;
  price: number;
  discountPrice?: number;
  stock: number;
}

// Store assigned to the signed-in manager (for the Add Product form)
export interface ManagerStoreInfo {
  assigned: boolean;
  storeId?: string;
  storeName?: string;
}

// Result of a store-scoped mutation
export type StoreMutationResult =
  | { status: "forbidden" }
  | { status: "not_found" }
  | { status: "invalid"; message: string }
  | { status: "ok"; product?: Product };