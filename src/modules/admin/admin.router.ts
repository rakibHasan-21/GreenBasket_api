import { Router, type NextFunction, type Request, type Response } from "express";
import {
  createManager,
  getAdminProfile,
  getAdminStats,
  getAllManagers,
  getAllTransactions,
  updateAdminProfile,
  updateManagerStatus,
} from "./admin.controller.js";

const adminRouter = Router();
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

const requireAdmin = async (
  req: Request & { user?: { id: string } },
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const cookie = req.headers.cookie;

    if (!cookie) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const response = await fetch(`${webUrl}/api/auth/get-session`, {
      headers: { cookie },
    });

    const session = (await response.json()) as {
      user?: { id?: string; role?: string };
    } | null;

    const role =
      typeof session?.user?.role === "string"
        ? session.user.role.trim().toLowerCase()
        : "";

    if (!response.ok || !session?.user?.id || role !== "admin") {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    req.user = { id: session.user.id };
    next();
  } catch (error) {
    console.error("Admin Auth Error:", error);

    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
  }
};

adminRouter.use(requireAdmin);

// Admin Overview Statistics
adminRouter.get("/stats", getAdminStats);

// Admin managers 
adminRouter.get("/managers", getAllManagers);
adminRouter.post("/managers", createManager);
adminRouter.patch("/managers/:id/status", updateManagerStatus);
adminRouter.get("/transactions", getAllTransactions);
adminRouter.get("/profile", getAdminProfile);
adminRouter.patch("/profile", updateAdminProfile);

export default adminRouter;
