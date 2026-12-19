import type { Request, Response } from "express";
import { resolveManagerStore } from "../manager.service.js";
import {
  getManagerOrders,
  updateManagerOrderStatus,
} from "./orders.service.js";

interface ManagerRequest extends Request {
  user?: {
    id?: string;
  };
}

const getRouteParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

export const getOrders = async (req: ManagerRequest, res: Response) => {
  try {
    const managerId = req.user?.id;

    if (!managerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const store = await resolveManagerStore(managerId);
    const storeKey = store?.storeId ?? store?.storeName;

    if (!store || !storeKey) {
      return res.status(403).json({
        success: false,
        message: "No store assigned to this manager",
      });
    }

    const orders = await getManagerOrders(storeKey, store.storeName);

    return res.status(200).json({
      success: true,
      message: "Orders fetched successfully",
      data: orders,
    });
  } catch (error) {
    console.error("Get Manager Orders Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch orders",
    });
  }
};

export const updateOrderStatus = async (req: ManagerRequest, res: Response) => {
  try {
    const managerId = req.user?.id;

    if (!managerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const orderId = getRouteParam(req.params.id);
    const { status } = req.body ?? {};

    if (typeof status !== "string") {
      return res.status(400).json({
        success: false,
        message: "Invalid order status",
      });
    }

    const store = await resolveManagerStore(managerId);
    const storeKey = store?.storeId ?? store?.storeName;

    if (!store || !storeKey) {
      return res.status(403).json({
        success: false,
        message: "No store assigned to this manager",
      });
    }

    const result = await updateManagerOrderStatus(
      orderId,
      storeKey,
      status,
      store.storeName
    );

    return res.status(200).json({
      success: true,
      ...result,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update order status";

    const statusCode =
      message === "Order not found in your store"
        ? 404
        : message === "Invalid order ID" ||
            message === "Invalid order status" ||
            message === "Assigned store not found"
          ? 400
          : 500;

    if (statusCode === 500) {
      console.error("Update Manager Order Status Error:", error);
    }

    return res.status(statusCode).json({
      success: false,
      message,
    });
  }
};
