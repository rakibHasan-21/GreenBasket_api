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

export interface ManagerOrderItem {
  productId?: string;
  name?: string;
  image?: string;
  storeName?: string;
  unit?: string;
  price?: number;
  originalPrice?: number;
  quantity?: number;
  lineTotal?: number;
}

export interface ManagerOrder {
  _id?: ObjectId;
  orderNumber?: string;
  customerId?: string | ObjectId;
  customerName?: string;
  contactNumber?: string;
  deliveryAddress?: string;
  items?: ManagerOrderItem[];
  totalQuantity?: number;
  subtotal?: number;
  totalAmount?: number;
  paymentStatus?: string;
  paymentMethod?: string;
  paymentTime?: Date | null;
  orderStatus?: string;
  // Older order documents may have stored the status under this field.
  status?: string;
  storeId?: string | ObjectId;
  storeName?: string;
  createdAt?: Date;
  updatedAt?: Date;
}
