import type { Request, Response } from "express";
import { getCustomerOverview } from "./customer.service.js";
import type { CustomerOverviewApiResponse } from "./customer.model.js";

interface AuthRequest extends Request {
  user?: {
    id: string;
  };
}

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
