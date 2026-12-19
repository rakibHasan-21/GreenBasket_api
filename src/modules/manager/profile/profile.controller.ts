import type { Request, Response } from "express";
import {
  getManagerProfile,
  updateManagerProfile,
} from "./profile.service.js";
import type { ManagerProfileUpdateInput } from "./profile.model.js";

interface AuthRequest extends Request {
  user?: {
    email?: string;
  };
}

const allowedFields = ["name", "phone", "image", "address"] as const;

const parseProfileUpdates = (
  body: unknown
): { updates: ManagerProfileUpdateInput } | { error: string } => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "Invalid profile data" };
  }

  const source = body as Record<string, unknown>;
  const updates: ManagerProfileUpdateInput = {};

  for (const field of allowedFields) {
    const value = source[field];

    if (value === undefined) continue;

    if (typeof value !== "string") {
      return { error: `Invalid ${field}` };
    }

    updates[field] = value.trim();
  }

  if (Object.keys(updates).length === 0) {
    return { error: "No valid fields to update" };
  }

  if (updates.name !== undefined && !updates.name) {
    return { error: "Name is required" };
  }

  return { updates };
};

export const getProfile = async (req: AuthRequest, res: Response) => {
  try {
    const email = req.user?.email;

    if (!email) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const profile = await getManagerProfile(email);

    return res.status(200).json({
      success: true,
      data: profile,
    });
  } catch (error) {
    console.error("Get Manager Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch profile",
    });
  }
};

export const updateProfile = async (req: AuthRequest, res: Response) => {
  try {
    const email = req.user?.email;

    if (!email) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
    }

    const parsed = parseProfileUpdates(req.body);

    if ("error" in parsed) {
      return res.status(400).json({
        success: false,
        message: parsed.error,
      });
    }

    const profile = await updateManagerProfile(email, parsed.updates);

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: profile,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update profile";
    const statusCode = message === "Manager not found" ? 404 : 400;

    return res.status(statusCode).json({
      success: false,
      message,
    });
  }
};
