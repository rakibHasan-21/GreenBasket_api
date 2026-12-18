import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { getManagerOverviewController } from "./manager.controller.js";

const managerRouter = Router();
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

interface ManagerRequestUser {
  id: string;
  storeId?: string;
  storeName?: string;
}

const getStringField = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const requireManager = async (
  req: Request & { user?: ManagerRequestUser },
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const cookie = req.headers.cookie;

    if (!cookie) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const response = await fetch(`${webUrl}/api/auth/get-session`, {
      headers: { cookie },
    });

    const session = (await response.json()) as {
      user?: {
        id?: string;
        role?: string;
        storeId?: string;
        storeName?: string;
      };
    } | null;

    const role = session?.user?.role?.toLowerCase().replace(/[\s_-]/g, "");
    const isManager = role === "manager" || role === "storemanager";

    if (!response.ok || !session?.user?.id || !isManager) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const storeId = getStringField(session.user.storeId);
    const storeName = getStringField(session.user.storeName);

    req.user = {
      id: session.user.id,
      ...(storeId ? { storeId } : {}),
      ...(storeName ? { storeName } : {}),
    };

    next();
  } catch (error) {
    console.error("Manager Auth Error:", error);

    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
  }
};

managerRouter.get("/overview", requireManager, getManagerOverviewController);

export default managerRouter;
