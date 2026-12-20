import { ObjectId, type Filter } from "mongodb";
import {
  orderCollection,
  type CustomerOrder,
  type CustomerOverview,
  type CustomerRecentOrder,
} from "./customer.model.js";

const isObjectIdString = (value: string): boolean =>
  /^[a-f\d]{24}$/i.test(value);

// Orders belong to the authenticated customer. Support both string ids
// (better-auth user ids) and ObjectId references in the orders collection.
const buildCustomerFilter = (customerId: string): Filter<CustomerOrder> => {
  const clauses: Filter<CustomerOrder>[] = [
    { customerId } as Filter<CustomerOrder>,
    { userId: customerId } as Filter<CustomerOrder>,
  ];

  if (isObjectIdString(customerId)) {
    const objectId = new ObjectId(customerId);
    clauses.push(
      { customerId: objectId } as Filter<CustomerOrder>,
      { userId: objectId } as Filter<CustomerOrder>
    );
  }

  return { $or: clauses };
};

const getRawOrderStatus = (order: CustomerOrder): string =>
  (order.orderStatus ?? order.status ?? "").trim();

const normalizeStatus = (status: string): string =>
  status.trim().toLowerCase().replace(/[_-]+/g, " ");

const PENDING_STATUSES = new Set(["pending"]);
// Existing order statuses use "Cancel". Keep common aliases for compatibility.
const CANCELLED_STATUSES = new Set(["cancel", "cancelled", "canceled"]);
// Existing order statuses end at "Out for Delivery"; treat it as completed
// while also accepting completed/delivered values from older records.
const COMPLETED_STATUSES = new Set([
  "out for delivery",
  "completed",
  "complete",
  "delivered",
]);

const getOrderAmount = (order: CustomerOrder): number =>
  typeof order.totalAmount === "number" && Number.isFinite(order.totalAmount)
    ? order.totalAmount
    : 0;

export const getCustomerOverview = async (
  customerId: string
): Promise<CustomerOverview> => {
  const orders = await orderCollection
    .find(buildCustomerFilter(customerId))
    .sort({ createdAt: -1, _id: -1 })
    .toArray();

  let pendingOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;

  for (const order of orders) {
    const status = normalizeStatus(getRawOrderStatus(order));

    if (PENDING_STATUSES.has(status)) {
      pendingOrders += 1;
    } else if (CANCELLED_STATUSES.has(status)) {
      cancelledOrders += 1;
    } else if (COMPLETED_STATUSES.has(status)) {
      completedOrders += 1;
    }
  }

  const recentOrders: CustomerRecentOrder[] = orders
    .slice(0, 5)
    .map((order) => {
      const orderId = order._id ? String(order._id) : "";
      const status = getRawOrderStatus(order);
      const createdAt = order.createdAt ?? order.updatedAt ?? null;

      return {
        _id: orderId,
        orderId,
        orderNumber: order.orderNumber ?? "",
        createdAt,
        date: createdAt,
        totalAmount: getOrderAmount(order),
        orderStatus: status,
        status,
        ...(order.paymentStatus
          ? { paymentStatus: order.paymentStatus }
          : {}),
      };
    });

  return {
    totalOrders: orders.length,
    pendingOrders,
    completedOrders,
    cancelledOrders,
    recentOrders,
  };
};
