
import { Request, Response } from "express";
import { AdminServiceError, createManagerService, getAdminProfileService, getAdminStatsService, getAllManagersService, getAllTransactionsService, updateAdminProfileService, updateManagerStatusService } from "./admin.service.js";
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

// Create Manager
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const createManager = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({
        success: false,
        message: "Invalid manager data",
      });
      return;
    }

    const {
      name,
      email,
      password,
      storeId,
      storeName,
      image,
      phone,
    } = body as Record<string, unknown>;

    if (typeof name !== "string" || !name.trim()) {
      res.status(400).json({
        success: false,
        message: "Name is required",
      });
      return;
    }

    if (typeof email !== "string" || !email.trim()) {
      res.status(400).json({
        success: false,
        message: "Email is required",
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (normalizedEmail.length > 254 || !EMAIL_PATTERN.test(normalizedEmail)) {
      res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
      return;
    }

    if (typeof password !== "string" || !password) {
      res.status(400).json({
        success: false,
        message: "Password is required",
      });
      return;
    }

    if (password.length < 6 || password.length > 128) {
      res.status(400).json({
        success: false,
        message: "Password must be between 6 and 128 characters",
      });
      return;
    }

    const optionalFields = { storeId, storeName, image, phone } as const;

    for (const [field, value] of Object.entries(optionalFields)) {
      if (value !== undefined && value !== null && typeof value !== "string") {
        res.status(400).json({
          success: false,
          message: `Invalid ${field}`,
        });
        return;
      }
    }

    const manager = await createManagerService({
      name: name.trim(),
      email: normalizedEmail,
      password,
      ...(typeof storeId === "string" ? { storeId } : {}),
      ...(typeof storeName === "string" ? { storeName } : {}),
      ...(typeof image === "string" ? { image } : {}),
      ...(typeof phone === "string" ? { phone } : {}),
    });

    res.status(201).json({
      success: true,
      message: "Manager account created successfully",
      data: manager,
    });
  } catch (error) {
    if (error instanceof AdminServiceError) {
      res.status(error.status).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Create Manager Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to create manager account",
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
    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({
        success: false,
        message: "Request body must be a JSON object",
      });
      return;
    }

    const { isActive } = body as { isActive?: unknown };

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
    if (error instanceof AdminServiceError) {
      res.status(error.status).json({
        success: false,
        message: error.message,
      });
      return;
    }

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
    if (error instanceof AdminServiceError) {
      res.status(error.status).json({
        success: false,
        message: error.message,
      });
      return;
    }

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

    const body = req.body;

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      res.status(400).json({
        success: false,
        message: "Request body must be a JSON object",
      });
      return;
    }

    const { name, image } = body as { name?: unknown; image?: unknown };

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
    if (error instanceof AdminServiceError) {
      res.status(error.status).json({
        success: false,
        message: error.message,
      });
      return;
    }

    console.error("Update Admin Profile Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update admin profile",
    });
  }
};