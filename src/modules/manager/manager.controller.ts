import type { Request, Response } from "express";
import {
  deleteMyStoreProductService,
  getManagerOverviewService,
  getMyStoreProductsService,
  updateMyStoreProductService,
} from "./manager.service.js";
import type {
  ManagerOverviewApiResponse,
  ProductUpdateInput,
} from "./manager.model.js";

export interface AuthenticatedRequest extends Request {
  user?: { id: string };
}

// Fields a manager is allowed to update (storeName / _id are intentionally
// not included so a product can never be moved to another store)
const stringFields = ["name", "description", "category", "unit"] as const;
const numberFields = [
  "price",
  "discountPrice",
  "discountPercentage",
  "stock",
] as const;
const booleanFields = ["isAvailable", "isFeatured", "isActive"] as const;

// Express 5 route params can be string | string[]
const getRouteId = (value: string | string[]): string =>
  Array.isArray(value) ? (value[0] ?? "") : value;

// Validate the PATCH payload and build the $set update object.
// Unknown keys are ignored; invalid values reject the whole request.
const parseUpdates = (body: unknown): ProductUpdateInput | null => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;

  const source = body as Record<string, unknown>;
  const updates: ProductUpdateInput = {};
  const target = updates as Record<string, unknown>;

  for (const key of Object.keys(source)) {
    const value = source[key];

    if ((stringFields as readonly string[]).includes(key)) {
      if (typeof value !== "string") return null;
      target[key] = value;
    } else if ((numberFields as readonly string[]).includes(key)) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        return null;
      }
      target[key] = value;
    } else if ((booleanFields as readonly string[]).includes(key)) {
      if (typeof value !== "boolean") return null;
      target[key] = value;
    } else if (key === "image") {
      if (
        !Array.isArray(value) ||
        !value.every((item) => typeof item === "string")
      ) {
        return null;
      }
      target[key] = value;
    }
    // every other key (including _id, storeId, storeName) is ignored
  }

  return updates;
};

// GET /api/v1/manager/overview
export const getManagerOverview = async (
  req: Request,
  res: Response<ManagerOverviewApiResponse>
): Promise<void> => {
  try {
    const overview = await getManagerOverviewService();

    res.status(200).json({
      success: true,
      message: "Manager overview retrieved successfully",
      data: overview,
    });
  } catch (error) {
    console.error("Manager Overview Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch manager overview",
    });
  }
};

// GET /api/v1/manager/products
export const getMyStoreProducts = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const managerId = req.user?.id;

    if (!managerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const products = await getMyStoreProductsService(managerId);

    res.status(200).json({
      success: true,
      message: "Store products retrieved successfully",
      data: products,
    });
  } catch (error) {
    console.error("Get Store Products Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch store products",
    });
  }
};

// PATCH /api/v1/manager/products/:id
export const updateMyStoreProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const managerId = req.user?.id;

    if (!managerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const updates = parseUpdates(req.body);

    if (!updates) {
      res.status(400).json({
        success: false,
        message: "Invalid update data",
      });
      return;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({
        success: false,
        message: "No valid fields to update",
      });
      return;
    }

    const result = await updateMyStoreProductService(
      managerId,
      getRouteId(req.params.id),
      updates
    );

    if (result.status === "forbidden") {
      res.status(403).json({
        success: false,
        message: "No store assigned to this manager",
      });
      return;
    }

    if (result.status === "not_found") {
      res.status(404).json({
        success: false,
        message: "Product not found in your store",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: result.product,
    });
  } catch (error) {
    console.error("Update Store Product Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to update product",
    });
  }
};

// DELETE /api/v1/manager/products/:id
export const deleteMyStoreProduct = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const managerId = req.user?.id;

    if (!managerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const result = await deleteMyStoreProductService(
      managerId,
      getRouteId(req.params.id)
    );

    if (result.status === "forbidden") {
      res.status(403).json({
        success: false,
        message: "No store assigned to this manager",
      });
      return;
    }

    if (result.status === "not_found") {
      res.status(404).json({
        success: false,
        message: "Product not found in your store",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Product deleted successfully",
    });
  } catch (error) {
    console.error("Delete Store Product Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to delete product",
    });
  }
};
