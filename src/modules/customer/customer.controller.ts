import type { Request, Response } from "express";
import { getCustomerOverview } from "./customer.service.js";
interface AuthRequest extends Request {
  user?: {
    id: string;
  };
}
export const customerOverview = async (
  req: AuthRequest,
  res: Response
) => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const result = await getCustomerOverview(customerId);

    return res.status(200).json({
      success: true,
      message: "Customer overview fetched successfully",
      data: result,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "Failed to fetch customer overview",
    });
  }
};