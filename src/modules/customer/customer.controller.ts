import type { Request, Response } from "express";
import {
  CustomerServiceError,
  cancelCustomerOrder as cancelCustomerOrderService,
  getCustomerOrders as getCustomerOrdersService,
  getCustomerOverview,
  getCustomerProfile as getCustomerProfileService,
  updateCustomerProfile as updateCustomerProfileService,
} from "./customer.service.js";
import type {
  CustomerOrderApiResponse,
  CustomerOrdersApiResponse,
  CustomerOverviewApiResponse,
  CustomerProfileApiResponse,
  CustomerProfileUpdateInput,
} from "./customer.model.js";

interface AuthRequest extends Request {
  user?: {
    id: string;
  };
}

const getRouteParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

const sendError = (res: Response, error: unknown, fallback: string): void => {
  if (error instanceof CustomerServiceError) {
    res.status(error.status).json({
      success: false,
      message: error.message,
    });
    return;
  }

  console.error(`${fallback}:`, error);

  res.status(500).json({
    success: false,
    message: fallback,
  });
};

export const customerOverview = async (
  req: AuthRequest,
  res: Response<CustomerOverviewApiResponse>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const result = await getCustomerOverview(customerId);

    res.status(200).json({
      success: true,
      message: "Customer overview fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Customer Overview Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch customer overview",
    });
  }
};

export const getCustomerOrders = async (
  req: AuthRequest,
  res: Response<CustomerOrdersApiResponse>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const orders = await getCustomerOrdersService(customerId);

    res.status(200).json({
      success: true,
      message: "Customer orders fetched successfully",
      data: orders,
    });
  } catch (error) {
    sendError(res, error, "Failed to fetch customer orders");
  }
};

export const cancelCustomerOrder = async (
  req: AuthRequest,
  res: Response<CustomerOrderApiResponse>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const orderId = getRouteParam(req.params.orderId);
    const order = await cancelCustomerOrderService(customerId, orderId);

    res.status(200).json({
      success: true,
      message: "Order cancelled successfully",
      data: order,
    });
  } catch (error) {
    sendError(res, error, "Failed to cancel order");
  }
};

export const getCustomerProfile = async (
  req: AuthRequest,
  res: Response<CustomerProfileApiResponse>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const profile = await getCustomerProfileService(customerId);

    if (!profile) {
      res.status(404).json({
        success: false,
        message: "Customer profile not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Customer profile fetched successfully",
      data: profile,
    });
  } catch (error) {
    sendError(res, error, "Failed to fetch customer profile");
  }
};

const profileFields = ["name", "email", "phone", "image"] as const;

const parseProfileUpdates = (
  body: unknown
): { updates: CustomerProfileUpdateInput } | { error: string } => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid profile data" };
  }

  const source = body as Record<string, unknown>;
  const updates: CustomerProfileUpdateInput = {};

  for (const field of profileFields) {
    const value = source[field];

    if (value === undefined) continue;

    if (typeof value !== "string") {
      return { error: `Invalid ${field}` };
    }

    updates[field] = value.trim();
  }

  if (Object.keys(updates).length === 0) {
    return { error: "No profile changes provided" };
  }

  return { updates };
};

export const updateCustomerProfile = async (
  req: AuthRequest,
  res: Response<CustomerProfileApiResponse>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const parsed = parseProfileUpdates(req.body);

    if ("error" in parsed) {
      res.status(400).json({
        success: false,
        message: parsed.error,
      });
      return;
    }

    const profile = await updateCustomerProfileService(
      customerId,
      parsed.updates
    );

    res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: profile,
    });
  } catch (error) {
    sendError(res, error, "Failed to update customer profile");
  }
};
