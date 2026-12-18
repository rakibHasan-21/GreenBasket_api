
import { Request, Response } from "express";
import { getAdminProfileService, getAdminStatsService, getAllManagersService, getAllTransactionsService, updateAdminProfileService, updateManagerStatusService } from "./admin.service.js";
import { AdminStatsApiResponse } from "./admin.model.js";

interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
  };
}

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


// admin 

export const getAllManagers = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const managers = await getAllManagersService();

    res.status(200).json({
      success: true,
      message: "Store managers retrieved successfully",
      data: managers,
    });
  } catch (error) {
    console.error("Get Managers Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve store managers",
    });
  }
};

// Activate / Deactivate Manager
export const updateManagerStatus = async (
  req: Request<{ id: string }, object, { isActive: boolean }>,
  res: Response
): Promise<void> => {
  try {
    const { id } = req.params;
    const { isActive } = req.body;

    if (typeof isActive !== "boolean") {
      res.status(400).json({
        success: false,
        message: "isActive must be a boolean",
      });
      return;
    }

    const updated = await updateManagerStatusService(id, isActive);

    if (!updated) {
      res.status(404).json({
        success: false,
        message: "Store manager not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: `Manager account ${isActive ? "activated" : "deactivated"} successfully`,
    });
  } catch (error) {
    console.error("Update Manager Status Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update manager status",
    });
  }
};



// Transactions

export const getAllTransactions = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const status =
      typeof req.query.status === "string"
        ? req.query.status.trim()
        : undefined;

    const transactions = await getAllTransactionsService(status);

    res.status(200).json({
      success: true,
      message: "Transactions retrieved successfully",
      data: transactions,
    });
  } catch (error) {
    console.error("Get Transactions Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve transactions",
    });
  }
};

// profile 
export const getAdminProfile = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const adminId = req.user?.id;

    if (!adminId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const admin = await getAdminProfileService(adminId);

    if (!admin) {
      res.status(404).json({
        success: false,
        message: "Admin profile not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Admin profile retrieved successfully",
      data: admin,
    });
  } catch (error) {
    console.error("Get Admin Profile Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve admin profile",
    });
  }
};

export const updateAdminProfile = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const adminId = req.user?.id;

    if (!adminId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const { name, image } = req.body;

    if (
      (name !== undefined && typeof name !== "string") ||
      (image !== undefined && typeof image !== "string")
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid profile information",
      });
      return;
    }

    if (
      (name !== undefined && !name.trim()) ||
      (image !== undefined && !image.trim())
    ) {
      res.status(400).json({
        success: false,
        message: "Name and image cannot be empty",
      });
      return;
    }

    if (name === undefined && image === undefined) {
      res.status(400).json({
        success: false,
        message: "No profile information provided",
      });
      return;
    }

    const updatedAdmin = await updateAdminProfileService(adminId, {
      ...(name !== undefined && { name: name.trim() }),
      ...(image !== undefined && { image: image.trim() }),
    });

    if (!updatedAdmin) {
      res.status(404).json({
        success: false,
        message: "Admin profile not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Admin profile updated successfully",
      data: updatedAdmin,
    });
  } catch (error) {
    console.error("Update Admin Profile Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update admin profile",
    });
  }
};