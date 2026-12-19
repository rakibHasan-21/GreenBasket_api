import { Router } from "express";
import {
  getOrders,
  updateOrderStatus,
} from "./orders.controller.js";

const ordersRouter = Router();

ordersRouter.get("/", getOrders);
ordersRouter.patch("/:id/status", updateOrderStatus);

export default ordersRouter;
