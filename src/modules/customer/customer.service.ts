import { orderCollection } from "./customer.model.js";

export const getCustomerOverview = async (customerId: string) => {
  const orders = await orderCollection.find({ customerId }).toArray();

  const totalOrders = orders.length;

  const pendingOrders = orders.filter(
    (order) => order.orderStatus === "Pending"
  ).length;

  const completedOrders = orders.filter(
    (order) => order.orderStatus === "Completed"
  ).length;

  const cancelledOrders = orders.filter(
    (order) => order.orderStatus === "Cancelled"
  ).length;

  const recentOrders = await orderCollection
    .find({ customerId })
    .sort({ createdAt: -1 })
    .limit(5)
    .toArray();

  return {
    totalOrders,
    pendingOrders,
    completedOrders,
    cancelledOrders,
    recentOrders,
  };
};