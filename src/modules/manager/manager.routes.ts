import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import {
  addMyStoreProduct,
  deleteMyStoreProduct,
  getManagerOverview,
  getManagerStore,
  getMyStoreProducts,
  updateMyStoreProduct,
} from "./manager.controller.js";

const router = Router();
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

// Verifies the session cookie and only lets signed-in managers through
const requireManager = async (
  req: Request & { user?: { id: string } },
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
      user?: { id?: string; role?: string };
    } | null;

    if (
      !response.ok ||
      !session?.user?.id ||
      session.user.role !== "manager"
    ) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    req.user = { id: session.user.id };
    next();
  } catch (error) {
    console.error("Manager Auth Error:", error);

    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
  }
};

// Manager Overview Statistics
router.get("/overview", getManagerOverview);

// Store assigned to the signed-in manager (used by the Add Product form)
router.get("/store", requireManager, getManagerStore);

// My Store - products of the manager's assigned store
router.get("/products", requireManager, getMyStoreProducts);
router.post("/products", requireManager, addMyStoreProduct);
router.patch("/products/:id", requireManager, updateMyStoreProduct);
router.delete("/products/:id", requireManager, deleteMyStoreProduct);

export default router;
