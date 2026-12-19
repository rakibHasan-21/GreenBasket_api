import { ObjectId, type Filter } from "mongodb";
import { db } from "../../../config/db.js";
import {
  ORDER_STATUSES,
  type ManagerOrder,
  type OrderStatus,
} from "./orders.model.js";

const ordersCollection = db.collection<ManagerOrder>("orders");

const isObjectIdString = (value: string): boolean =>
  /^[a-f\d]{24}$/i.test(value);

// Match orders belonging to the manager's assigned store. Order documents
// may store the store reference as an ObjectId, a string id, or a store name.
const buildStoreFilter = (
  storeId: string,
  storeName?: string
): Filter<ManagerOrder> | null => {
  const clauses: Filter<ManagerOrder>[] = [];

  if (storeId) {
    clauses.push({ storeId } as Filter<ManagerOrder>);
    clauses.push({ storeName: storeId } as Filter<ManagerOrder>);

    if (isObjectIdString(storeId)) {
      clauses.push({
        storeId: new ObjectId(storeId),
      } as Filter<ManagerOrder>);
    }
  }

  if (storeName && storeName !== storeId) {
    clauses.push({ storeName } as Filter<ManagerOrder>);
  }

  if (clauses.length === 0) return null;
  if (clauses.length === 1) return clauses[0];

  return { $or: clauses };
};

export const getManagerOrders = async (
  storeId: string,
  storeName?: string
) => {
  const storeFilter = buildStoreFilter(storeId, storeName);

  if (!storeFilter) return [];

  return await ordersCollection
    .find(storeFilter)
    .sort({ createdAt: -1, _id: -1 })
    .project({
      _id: 1,
      orderNumber: 1,
      customerName: 1,
      createdAt: 1,
      totalAmount: 1,
      paymentStatus: 1,
      orderStatus: 1,
    })
    .toArray();
};

export const updateManagerOrderStatus = async (
  orderId: string,
  storeId: string,
  status: string,
  storeName?: string
) => {
  if (!isObjectIdString(orderId)) {
    throw new Error("Invalid order ID");
  }

  if (!(ORDER_STATUSES as readonly string[]).includes(status)) {
    throw new Error("Invalid order status");
  }

  const storeFilter = buildStoreFilter(storeId, storeName);

  if (!storeFilter) {
    throw new Error("Assigned store not found");
  }

  const result = await ordersCollection.updateOne(
    {
      $and: [{ _id: new ObjectId(orderId) }, storeFilter],
    } as Filter<ManagerOrder>,
    {
      $set: {
        orderStatus: status as OrderStatus,
        updatedAt: new Date(),
      },
    }
  );

  if (!result.matchedCount) {
    throw new Error("Order not found in your store");
  }

  return { message: "Order status updated successfully" };
};
