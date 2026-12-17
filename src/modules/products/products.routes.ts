
import { Router } from "express";
import productsController from "./products.controller.js";

const productsRouter = Router();

productsRouter.get("/", productsController.getAllProducts);
productsRouter.get("/featured", productsController.getFeaturedProducts);
productsRouter.get("/offers", productsController.getAllOffers);
productsRouter.get("/:id", productsController.getProductById);

export default productsRouter;
