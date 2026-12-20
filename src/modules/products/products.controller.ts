
import { Request, Response } from "express";
import productsService from "./products.service.js";

// All products
const getAllProducts = async (req: Request, res: Response) => {
  try {
    const query = req.query;
    const toStringValue = (value: unknown) =>
      typeof value === "string" ? value : undefined;
    const toNumber = (value: unknown) => {
      if (typeof value !== "string" || value.trim() === "") return undefined;
      const num = Number(value);
      return Number.isFinite(num) ? num : undefined;
    };

    const sortValue = toStringValue(query.sort);
    const availabilityValue = toStringValue(query.availability);

    const result = await productsService.loadAllProducts({
      search: toStringValue(query.search),
      category: toStringValue(query.category),
      store: toStringValue(query.store),
      availability:
        availabilityValue === "all" ||
        availabilityValue === "in-stock" ||
        availabilityValue === "out-of-stock"
          ? availabilityValue
          : undefined,
      minPrice: toNumber(query.minPrice),
      maxPrice: toNumber(query.maxPrice),
      sort:
        sortValue === "price-low" || sortValue === "price-high" || sortValue === "newest"
          ? sortValue
          : undefined,
      page: toNumber(query.page),
      limit: toNumber(query.limit),
    });

    res.status(200).send({
      success: true,
      data: result.products,
      pagination: result.pagination,
      filters: result.filters,
    });
  } catch (error) {
    console.error("Failed to fetch products:", error);
    res.status(500).send({
      success: false,
      message: "Failed to fetch products",
    });
  }
};

// Featured products
const getFeaturedProducts = async (req: Request, res: Response) => {
  try {
    const products = await productsService.loadFeaturedProducts();
    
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

    const product = await productsService.loadProductById(id);

    if (!product) {
      return res.status(404).send({
        success: false,
        message: "Product not found",
      });
    }

    return res.status(200).send({
      success: true,
      data: product,
    });
  } catch (error) {
    return res.status(500).send({
      success: false,
      message: "Failed to fetch product details",
    });
  }
};

// All offers
const getAllOffers = async (req: Request, res: Response) => {
  try {
    const offers = await productsService.loadAllOffers();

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
