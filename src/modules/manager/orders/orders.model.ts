import type { ObjectId } from "mongodb";

export const ORDER_STATUSES = [
  "Pending",
  "Confirm",
  "Processing",
  "Cancel",
  "Ready for Delivery",
  "Out for Delivery",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export interface ManagerOrder {
  _id?: ObjectId;
  orderNumber?: string;
  customerName?: string;
  createdAt?: Date;
  updatedAt?: Date;
  totalAmount?: number;
  paymentStatus?: string;
  orderStatus?: string;
  storeId?: string | ObjectId;
  storeName?: string;
}
