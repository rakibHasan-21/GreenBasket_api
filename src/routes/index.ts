import { Router } from "express";
import offersRouter from "../modules/offers/offers.routes.js";
import productsRouter from "../modules/products/products.routes.js";

const router = Router();

router.use("/offers", offersRouter);
router.use("/products", productsRouter);

export default router;