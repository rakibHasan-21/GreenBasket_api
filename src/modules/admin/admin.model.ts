
export interface AdminStats {
  totalCustomers: number;
  totalManagers: number;
  totalStores: number;
  totalProducts: number;
  totalOrders: number;
  pendingOrders: number;
  deliveredOrders: number;
  totalRevenue: number;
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
