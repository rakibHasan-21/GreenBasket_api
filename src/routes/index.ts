import { Router } from "express";
import productsRouter from "../modules/products/products.routes.js";
import cartRouter from "../modules/cart/cart.routes.js";

const router = Router();

router.use("/products", productsRouter);
router.use("/cart", cartRouter);

export default router;