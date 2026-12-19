import type { Request, Response } from "express";
import { getTotalProducts } from "./manager.service.js";

export const getManagerOverview = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const totalProducts = await getTotalProducts();

    res.status(200).json({
      success: true,
      totalProducts,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch total products",
    });
  }
};