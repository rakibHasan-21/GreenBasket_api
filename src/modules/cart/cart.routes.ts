import { Router } from "express";
import cartController from "./cart.controller.js";

const cartRouter = Router();

cartRouter.get("/", cartController.getMyCart);
cartRouter.post("/", cartController.addToCart);
cartRouter.patch("/:productId", cartController.updateCart);
cartRouter.delete("/:productId", cartController.removeFromCart);

export default cartRouter;
