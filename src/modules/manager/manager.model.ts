import { ObjectId } from "mongodb";
import type { Product } from "../products/products.model.js";
import { productCollection } from "../products/products.model.js";

export const getManagerProducts = async (storeId: string) => {
  return await productCollection.find({ storeId }).toArray();
};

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

// Result of a store-scoped mutation
export type StoreMutationResult =
  | { status: "forbidden" }
  | { status: "not_found" }
  | { status: "ok"; product?: Product };