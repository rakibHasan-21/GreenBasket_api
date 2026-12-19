import { Router } from "express";
import { getManagerOverview } from "./manager.controller.js";

const router = Router();

router.get("/overview", getManagerOverview);

export default router;