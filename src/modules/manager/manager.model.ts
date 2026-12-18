import { ObjectId } from "mongodb";

export interface ManagerOverviewStats {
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
  data?: ManagerOverviewStats;
}

export interface ManagerUser {
  _id: ObjectId | string;
  role?: string;
  isActive?: boolean;
  storeId?: ObjectId | string;
  store_id?: ObjectId | string;
  storeName?: string;
  store_name?: string;
  store?: ObjectId | string | { _id?: ObjectId | string; storeId?: ObjectId | string; name?: string; storeName?: string };
  assignedStoreId?: ObjectId | string;
  assignedStoreName?: string;
  assignedStore?: ObjectId | string | { _id?: ObjectId | string; storeId?: ObjectId | string; name?: string; storeName?: string };
}

export interface StoreDocument {
  _id?: ObjectId | string;
  storeId?: ObjectId | string;
  name?: string;
  storeName?: string;
  title?: string;
  managerId?: ObjectId | string;
  manager?: ObjectId | string | { _id?: ObjectId | string };
}
