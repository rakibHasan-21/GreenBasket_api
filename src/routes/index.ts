import { Router } from "express";
import productsRouter from "../modules/products/products.routes.js";
import cartRouter from "../modules/cart/cart.routes.js";
import adminRouter from "../modules/admin/admin.router.js";
import managerRouter from "../modules/manager/manager.routes.js";
import customerRouter from "../modules/customer/customer.routes.js";

const router = Router();

router.use("/products", productsRouter);
router.use("/cart", cartRouter);
router.use("/admin", adminRouter );
router.use("/manager", managerRouter);
router.use("/customer", customerRouter);


export default router;