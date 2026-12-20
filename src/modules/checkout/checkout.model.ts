import type { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import type { OrderStatus } from "../manager/orders/orders.model.js";

export const PAYMENT_STATUSES = ["Paid", "Unpaid"] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface CheckoutItem {
  productId: string;
  name: string;
  image: string;
  storeName: string;
  unit?: string;
  price: number;
  originalPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface CheckoutOrder {
  _id?: ObjectId;
  orderNumber: string;
  customerId: string;
  customerName: string;
  contactNumber: string;
  deliveryAddress: string;
  items: CheckoutItem[];
  totalQuantity: number;
  subtotal: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  paymentMethod: string;
  stripeSessionId?: string;
  stripeTransactionId?: string | null;
  paymentTime?: Date | null;
  orderStatus: OrderStatus;
  storeId?: string;
  storeName?: string;
  createdAt: Date;
  updatedAt: Date;
}

// Stored in the existing `transactions` collection so the admin revenue and
// transaction views stay in sync with Stripe payments.
export interface CheckoutTransaction {
  _id?: ObjectId;
  transactionId: string;
  orderId: ObjectId;
  customerId: ObjectId | string;
  amount: number;
  status: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface CheckoutDeliveryInput {
  customerName?: unknown;
  contactNumber?: unknown;
  deliveryAddress?: unknown;
}

export interface CheckoutOrderDto {
  orderId: string;
  orderNumber: string;
  customerName: string;
  contactNumber: string;
  deliveryAddress: string;
  items: CheckoutItem[];
  totalQuantity: number;
  subtotal: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  orderStatus: string;
  stripeTransactionId: string | null;
  paymentTime: Date | null;
  createdAt: Date;
}

export interface CheckoutSessionResult {
  checkoutUrl: string;
  sessionId: string;
  orderId: string;
  orderNumber: string;
  totalAmount: number;
}

export interface CheckoutApiResponse<T> {
  success: boolean;
  message: string;
  data?: T;
}

export const ordersCollection = db.collection<CheckoutOrder>("orders");
export const transactionsCollection =
  db.collection<CheckoutTransaction>("transactions");
