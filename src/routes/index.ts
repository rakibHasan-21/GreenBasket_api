import { Router } from "express";
import productsRouter from "../modules/products/products.routes.js";
import adminRouter from "../modules/admin/admin.router.js";
import managerRouter from "../modules/manager/manager.routes.js";
import customerRouter from "../modules/customer/customer.routes.js";
import chatRouter from "../modules/chat/chat.routes.js";

const router = Router();

router.use("/products", productsRouter);
router.use("/admin", adminRouter );
router.use("/manager", managerRouter);
router.use("/customer", customerRouter);
router.use("/chat", chatRouter)


export default router;