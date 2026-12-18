
import { Request, Response } from "express";
import { getAdminStatsService } from "./admin.service.js";
import { AdminStatsApiResponse } from "./admin.model.js";

export const getAdminStats = async (
  req: Request,
  res: Response<AdminStatsApiResponse>
): Promise<void> => {
  try {
    const stats = await getAdminStatsService();

    res.status(200).json({
      success: true,
      message: "Admin statistics retrieved successfully",
      data: stats,
    });
  } catch (error) {
    console.error("Admin Stats Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve admin statistics",
    });
  }
};
