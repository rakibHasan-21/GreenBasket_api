
import { Request, Response } from "express";
import cartService from "./cart.service.js";

// Add Product to Cart
const addToCart = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please login first",
      });
    }

    const result = await cartService.addToCart(userId, req.body);

    return res.status(201).json({
      success: true,
      message: "Product added to cart successfully",
      data: result,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to add product to cart",
    });
  }
};

// Get My Cart
const getMyCart = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please login first",
      });
    }

    const result = await cartService.getMyCart(userId);

    return res.status(200).json({
      success: true,
      message: "Cart retrieved successfully",
      data: result,
    });
  } catch (error: any) {
    return res.status(500).json({
      success: false,
      message: error.message || "Failed to retrieve cart",
    });
  }
};

// Update Cart Quantity
const updateCart = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please login first",
      });
    }

    const result = await cartService.updateCart(
      userId,
      req.params.id as string,
      req.body
    );

    return res.status(200).json({
      success: true,
      message: "Cart updated successfully",
      data: result,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to update cart",
    });
  }
};

// Remove Product from Cart
const removeFromCart = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Please login first",
      });
    }

    const result = await cartService.removeFromCart(
      userId,
      req.params.id as string
    );

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result,
    });
  } catch (error: any) {
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to remove product from cart",
    });
  }
};

export default {
  addToCart,
  getMyCart,
  updateCart,
  removeFromCart,
};
