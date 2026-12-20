import type { Request, Response } from "express";
import cartService from "./cart.service.js";
import type { CartApiResponse } from "./cart.model.js";

interface AuthRequest extends Request {
  user?: {
    id: string;
  };
}

const getRouteParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

const getErrorStatus = (message: string): number => {
  if (message === "Product not found" || message === "Cart item not found") {
    return 404;
  }

  if (
    message === "Invalid product ID" ||
    message === "Product ID is required" ||
    message.startsWith("Quantity must be")
  ) {
    return 400;
  }

  return 500;
};

const sendError = (res: Response<CartApiResponse>, error: unknown): void => {
  const message =
    error instanceof Error ? error.message : "Something went wrong";
  const status = getErrorStatus(message);

  if (status === 500) {
    console.error("Cart Error:", error);
  }

  res.status(status).json({
    success: false,
    message: status === 500 ? "Failed to process cart request" : message,
  });
};

const getUserId = (req: AuthRequest): string | undefined => req.user?.id;

// Add Product to Cart
const addToCart = async (
  req: AuthRequest,
  res: Response<CartApiResponse>
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const result = await cartService.addToCart(userId, req.body);

    res.status(201).json({
      success: true,
      message: "Product added to cart successfully",
      data: result,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// Get My Cart
const getMyCart = async (
  req: AuthRequest,
  res: Response<CartApiResponse>
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const result = await cartService.getMyCart(userId);

    res.status(200).json({
      success: true,
      message: "Cart retrieved successfully",
      data: result,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// Update Cart Quantity
const updateCart = async (
  req: AuthRequest,
  res: Response<CartApiResponse>
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const productId = getRouteParam(req.params.productId);
    const result = await cartService.updateCart(
      userId,
      productId,
      req.body
    );

    res.status(200).json({
      success: true,
      message: "Cart updated successfully",
      data: result,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// Remove Product from Cart
const removeFromCart = async (
  req: AuthRequest,
  res: Response<CartApiResponse>
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const productId = getRouteParam(req.params.productId);
    const result = await cartService.removeFromCart(userId, productId);

    res.status(200).json({
      success: true,
      message: "Product removed from cart successfully",
      data: result,
    });
  } catch (error) {
    sendError(res, error);
  }
};

export default {
  addToCart,
  getMyCart,
  updateCart,
  removeFromCart,
};
