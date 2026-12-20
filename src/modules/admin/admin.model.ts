import { ObjectId } from "mongodb";

export interface AdminMonthlySale {
  month: string; // YYYY-MM
  revenue: number;
  orders: number;
}

export interface AdminOrderStatusStat {
  status: string;
  count: number;
}

export interface AdminStats {
  totalUsers: number;
  totalCustomers: number;
  totalManagers: number;
  totalStores: number;
  totalProducts: number;
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  totalRevenue: number;
  monthlySales: AdminMonthlySale[];
  orderStatusBreakdown: AdminOrderStatusStat[];
}

export interface RevenueDocument {
  _id: null;
  totalRevenue: number;
}

export interface AdminStatsApiResponse {
  success: boolean;
  message: string;
  data?: AdminStats;
}

// admin  StoreManager 
export interface StoreManager {
  _id: ObjectId;
  name: string;
  email: string;
  image?: string;
  role: "manager";
  isActive: boolean;
  // Store assigned to the manager by the admin (may be unset)
  storeId?: string;
  storeName?: string;
  createdAt?: Date;
}

export interface ManagerStatusInput {
  isActive: boolean;
}

export interface ManagerApiResponse {
  success: boolean;
  message: string;
  data?: StoreManager | StoreManager[];
}

// Transaction 

export interface Transaction {
  _id: ObjectId;
  transactionId: string;
  orderId: ObjectId;
  customerId: ObjectId;
  amount: number;
  status: string;
}

export interface TransactionResponse {
  _id: ObjectId;
  transactionId: string;
  orderNumber: string;
  customer: {
    name: string;
    email: string;
  } | null;
  amount: number;
  paymentStatus: string;
}

export interface TransactionApiResponse {
  success: boolean;
  message: string;
  data?: TransactionResponse[];
}

// Profile 
export interface AdminProfileUpdateInput {
  name?: string;
  image?: string;
}

export interface AdminProfileResponse {
  _id: ObjectId;
  name: string;
  email: string;
  image?: string;
  role: string;
}