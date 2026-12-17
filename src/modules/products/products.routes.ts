import { Router } from "express";
import productsController from "./products.controller.js";

const productsRouter = Router();

productsRouter.get("/featured", productsController.getAllProducts);
productsRouter.get("/:id", productsController.getProductById);

export default productsRouter;
