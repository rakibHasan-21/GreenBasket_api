import { Router } from "express";
import offersController from "./offers.controller.js";

const offersRouter = Router();

offersRouter.get("/", offersController.getAllOffers);

export default offersRouter;