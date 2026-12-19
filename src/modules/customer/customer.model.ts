import { db } from "../../config/db.js";
import type { Collection, Document } from "mongodb";

export interface Order extends Document {
  customerId: string;
  orderNumber: string;
  totalAmount: number;
  orderStatus: string;
  createdAt: Date;
}

export const orderCollection: Collection<Order> =
  db.collection<Order>("orders");