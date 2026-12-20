import { Router } from "express";
import checkoutController from "./checkout.controller.js";

const checkoutRouter = Router();

checkoutRouter.post("/session", checkoutController.createCheckoutSession);
checkoutRouter.get(
  "/session/:sessionId",
  checkoutController.getCheckoutOrderBySession
);
checkoutRouter.get("/orders/:orderId", checkoutController.getCheckoutOrderById);

export default checkoutRouter;
