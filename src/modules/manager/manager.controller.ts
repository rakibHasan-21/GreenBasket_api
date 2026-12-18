import { Request, Response } from "express";
import { ManagerOverviewApiResponse } from "./manager.model.js";
import { getManagerOverviewService } from "./manager.service.js";

interface ManagerRequest extends Request {
  user?: {
    id?: string;
    storeId?: string;
    storeName?: string;
  };
}

export const getManagerOverviewController = async (
  req: ManagerRequest,
  res: Response<ManagerOverviewApiResponse>
): Promise<void> => {
  try {
    const managerId = req.user?.id;
    const storeId = req.user?.storeId;

    if (!managerId && !storeId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const result = await getManagerOverviewService(managerId ?? storeId!, {
      storeId,
      storeName: req.user?.storeName,
    });

    if (!result) {
      res.status(403).json({
        success: false,
        message: "No assigned store found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Manager overview statistics retrieved successfully",
      data: result,
    });
  } catch (error) {
    console.error("Manager Overview Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve manager overview statistics",
    });
  }
};

export default {
  getManagerOverviewController,
};
