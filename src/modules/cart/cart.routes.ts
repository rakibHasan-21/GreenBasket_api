import { Router } from "express";
import cartController from "./cart.controller.js";

const cartRouter = Router();

cartRouter.post("/", cartController.addToCart);
cartRouter.get("/", cartController.getMyCart);
cartRouter.patch("/:id", cartController.updateCart);
cartRouter.delete("/:id", cartController.removeFromCart);

export default cartRouter;