import type { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import type { ManagerOrder } from "../manager/orders/orders.model.js";

export interface CustomerOrder extends ManagerOrder {
  customerId?: string | ObjectId;
  userId?: string | ObjectId;
  status?: string;
}

export interface CustomerRecentOrder {
  _id: string;
  orderId: string;
  orderNumber: string;
  createdAt: Date | null;
  date: Date | null;
  totalAmount: number;
  orderStatus: string;
  status: string;
  paymentStatus?: string;
}

export interface CustomerOverview {
  totalOrders: number;
  pendingOrders: number;
  completedOrders: number;
  cancelledOrders: number;
  recentOrders: CustomerRecentOrder[];
}

export interface CustomerOverviewApiResponse {
  success: boolean;
  message: string;
  data?: CustomerOverview;
}

export const orderCollection = db.collection<CustomerOrder>("orders");
