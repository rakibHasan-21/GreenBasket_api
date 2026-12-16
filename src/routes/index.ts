import { Router } from "express";
import offersRouter from "../modules/offers/offers.routes.js";

const router = Router();

router.use("/offers", offersRouter);

export default router;