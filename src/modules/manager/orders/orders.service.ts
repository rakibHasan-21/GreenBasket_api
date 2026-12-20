import { ObjectId, type Filter } from "mongodb";
import { db } from "../../../config/db.js";
import { productCollection } from "../../products/products.model.js";
import { resolveManagerStore } from "../manager.service.js";
import {
  ORDER_STATUSES,
  type ManagerOrder,
  type OrderStatus,
} from "./orders.model.js";

const ordersCollection = db.collection<ManagerOrder>("orders");

const isObjectIdString = (value: string): boolean =>
  /^[a-f\d]{24}$/i.test(value);

const toStoreKey = (value: unknown): string | null => {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value instanceof ObjectId) return value.toHexString();
  return null;
};

interface ManagerStoreScope {
  storeIds: string[];
  storeNames: string[];
}

// Orders belong to the stores the manager operates. An admin-assigned store
// on the manager user document is honoured, and the store names on products
// the manager created are also used (managers enter their store name when
// adding products, and real manager accounts often have no explicit
// assignment).
const getManagerStoreScope = async (
  managerId: string
): Promise<ManagerStoreScope | null> => {
  const storeIds = new Set<string>();
  const storeNames = new Set<string>();

  const assignedStore = await resolveManagerStore(managerId);

  if (assignedStore?.storeId) storeIds.add(assignedStore.storeId);
  if (assignedStore?.storeName) storeNames.add(assignedStore.storeName);

  const products = await productCollection
    .find({ managerId })
    .project<{ storeName?: unknown }>({ storeName: 1 })
    .toArray();

  for (const product of products) {
    const storeName = toStoreKey(product.storeName);

    if (storeName) storeNames.add(storeName);
  }

  // The assigned store id may itself be a store name in older data.
  for (const storeId of storeIds) {
    storeNames.add(storeId);
  }

  if (storeIds.size === 0 && storeNames.size === 0) {
    return null;
  }

  return {
    storeIds: [...storeIds],
    storeNames: [...storeNames],
  };
};

// Match orders belonging to any of the manager's stores. Order documents
// may store the store reference as an ObjectId, a string id, or a store
// name, and multi-store orders carry store names on their items.
const buildStoreFilter = (
  scope: ManagerStoreScope
): Filter<ManagerOrder> | null => {
  const clauses: Filter<ManagerOrder>[] = [];

  for (const storeId of scope.storeIds) {
    clauses.push({ storeId } as Filter<ManagerOrder>);

    if (isObjectIdString(storeId)) {
      clauses.push({
        storeId: new ObjectId(storeId),
      } as Filter<ManagerOrder>);
    }
  }

  for (const storeName of scope.storeNames) {
    clauses.push({ storeName } as Filter<ManagerOrder>);
    clauses.push({
      "items.storeName": storeName,
    } as Filter<ManagerOrder>);
  }

  if (clauses.length === 0) return null;
  if (clauses.length === 1) return clauses[0];

  return { $or: clauses };
};

const normalizeOrderStatus = (order: ManagerOrder): string =>
  (order.orderStatus ?? order.status ?? "").trim() || "Pending";

const resolveOrderStoreName = (
  order: ManagerOrder,
  scope: ManagerStoreScope
): string => {
  const orderStoreName = toStoreKey(order.storeName);

  if (orderStoreName) return orderStoreName;

  const itemStoreName = (order.items ?? [])
    .map((item) => toStoreKey(item.storeName))
    .find(
      (name): name is string =>
        Boolean(name) &&
        (scope.storeNames.includes(name as string) ||
          scope.storeIds.includes(name as string))
    );

  return itemStoreName ?? "";
};

const toManagerOrder = (
  order: ManagerOrder,
  scope: ManagerStoreScope
): ManagerOrder => ({
  ...order,
  items: Array.isArray(order.items) ? order.items : [],
  storeName: resolveOrderStoreName(order, scope),
  paymentStatus: order.paymentStatus?.trim() || "Unpaid",
  orderStatus: normalizeOrderStatus(order),
  createdAt: order.createdAt ?? order.updatedAt ?? undefined,
});

export const getManagerOrders = async (
  managerId: string
): Promise<ManagerOrder[]> => {
  const scope = await getManagerStoreScope(managerId);

  if (!scope) return [];

  const storeFilter = buildStoreFilter(scope);

  if (!storeFilter) return [];

  const orders = await ordersCollection
    .find(storeFilter)
    .sort({ createdAt: -1, _id: -1 })
    .project({
      _id: 1,
      orderNumber: 1,
      customerId: 1,
      customerName: 1,
      contactNumber: 1,
      deliveryAddress: 1,
      items: 1,
      totalQuantity: 1,
      subtotal: 1,
      totalAmount: 1,
      paymentStatus: 1,
      paymentMethod: 1,
      paymentTime: 1,
      orderStatus: 1,
      status: 1,
      storeId: 1,
      storeName: 1,
      createdAt: 1,
      updatedAt: 1,
    })
    .toArray();

  return orders.map((order) => toManagerOrder(order, scope));
};

const findCanonicalStatus = (status: string): OrderStatus | null => {
  const normalized = status.trim().toLowerCase();

  return (
    ORDER_STATUSES.find((item) => item.toLowerCase() === normalized) ?? null
  );
};

export const updateManagerOrderStatus = async (
  orderId: string,
  managerId: string,
  status: string
) => {
  if (!isObjectIdString(orderId)) {
    throw new Error("Invalid order ID");
  }

  const canonicalStatus = findCanonicalStatus(status);

  if (!canonicalStatus) {
    throw new Error("Invalid order status");
  }

  const scope = await getManagerStoreScope(managerId);

  if (!scope) {
    throw new Error("No store assigned to this manager");
  }

  const storeFilter = buildStoreFilter(scope);

  if (!storeFilter) {
    throw new Error("No store assigned to this manager");
  }

  const result = await ordersCollection.updateOne(
    {
      $and: [{ _id: new ObjectId(orderId) }, storeFilter],
    } as Filter<ManagerOrder>,
    {
      $set: {
        orderStatus: canonicalStatus,
        updatedAt: new Date(),
      },
    }
  );

  if (!result.matchedCount) {
    throw new Error("Order not found in your store");
  }

  return { message: "Order status updated successfully" };
};
