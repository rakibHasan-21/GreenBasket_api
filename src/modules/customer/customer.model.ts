import type { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import type { ManagerOrder } from "../manager/orders/orders.model.js";

export interface CustomerOrder extends ManagerOrder {
  customerId?: string | ObjectId;
  userId?: string | ObjectId;
  status?: string;
}

export interface CustomerOrderSummary {
  orderId: string;
  orderNumber: string;
  storeName: string;
  createdAt: Date | null;
  totalAmount: number;
  paymentStatus: string;
  orderStatus: string;
  canCancel: boolean;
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
  totalSpending: number;
  recentOrders: CustomerRecentOrder[];
}

export interface CustomerUser {
  _id?: ObjectId;
  name?: string;
  email?: string;
  phone?: string;
  // Older customer documents may have stored the number under this field.
  contactNumber?: string;
  image?: string;
  role?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  image: string;
  role: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

export interface CustomerProfileUpdateInput {
  name?: string;
  email?: string;
  phone?: string;
  image?: string;
}

export interface CustomerOverviewApiResponse {
  success: boolean;
  message: string;
  data?: CustomerOverview;
}

export interface CustomerOrdersApiResponse {
  success: boolean;
  message: string;
  data?: CustomerOrderSummary[];
}

export interface CustomerOrderApiResponse {
  success: boolean;
  message: string;
  data?: CustomerOrderSummary;
}

export interface CustomerProfileApiResponse {
  success: boolean;
  message: string;
  data?: CustomerProfile;
}

export const orderCollection = db.collection<CustomerOrder>("orders");
export const userCollection = db.collection<CustomerUser>("user");
