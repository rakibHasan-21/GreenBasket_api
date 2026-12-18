import { Router } from "express";
import {
    getAdminProfile,
  getAdminStats,
  getAllManagers,
  getAllTransactions,
  updateAdminProfile,
  updateManagerStatus,
} from "./admin.controller.js";

const adminRouter = Router();

// Admin Overview Statistics
adminRouter.get("/stats", getAdminStats);

// Admin managers 
adminRouter.get("/managers", getAllManagers);
adminRouter.patch("/managers/:id/status", updateManagerStatus);
adminRouter.get("/transactions", getAllTransactions);
adminRouter.get("/profile", getAdminProfile);
adminRouter.patch("/profile", updateAdminProfile);

export default adminRouter;
