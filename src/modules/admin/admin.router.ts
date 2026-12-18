
import { Router } from "express";
import { getAdminStats } from "./admin.controller.js";

const adminRouter = Router();

// Admin Overview Statistics
adminRouter.get("/stats", getAdminStats);

export default adminRouter;
