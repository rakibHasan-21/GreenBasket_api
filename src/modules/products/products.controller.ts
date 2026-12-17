
import { Request, Response } from "express";
import ProductService from "./products.service.js";

// All products
const getAllProducts = async (req: Request, res: Response) => {
  try {
    const products = await ProductService.loadAllProducts();

    res.status(200).send({
      success: true,
      data: products,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Failed to fetch products",
    });
  }
};

// Featured products without discount
const getFeaturedProducts = async (req: Request, res: Response) => {
  try {
    const products = await ProductService.loadFeaturedProducts();

    res.status(200).send({
      success: true,
      data: products,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Failed to fetch featured products",
    });
  }
};

// Single product details
const getProductById = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const product = await ProductService.loadProductById(id);

    if (!product) {
      return res.status(404).send({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).send({
      success: true,
      data: product,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Failed to fetch product details",
    });
  }
};

// All offers
const getAllOffers = async (req: Request, res: Response) => {
  try {
    const offers = await ProductService.loadAllOffers();

    res.status(200).send({
      success: true,
      data: offers,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Failed to fetch offers",
    });
  }
};

export default {
  getAllProducts,
  getFeaturedProducts,
  getProductById,
  getAllOffers,
};
