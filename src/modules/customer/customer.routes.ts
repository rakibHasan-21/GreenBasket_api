import { Router } from "express";
import { customerOverview } from "./customer.controller.js";
// Import your existing customer authentication middleware.

const customerRouter = Router();

customerRouter.get("/overview", customerOverview);

export default customerRouter;