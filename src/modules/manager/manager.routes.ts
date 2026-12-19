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

// Resolves the signed-in manager's id from the session cookie, or null
const resolveManagerId = async (req: Request): Promise<string | null> => {
  try {
    const cookie = req.headers.cookie;

    if (!cookie) return null;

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
      return null;
    }

    return session.user.id;
  } catch (error) {
    console.error("Manager Auth Error:", error);
    return null;
  }
};

// Verifies the session cookie and only lets signed-in managers through
const requireManager = async (
  req: Request & { user?: { id: string } },
  res: Response,
  next: NextFunction
): Promise<void> => {
  const managerId = await resolveManagerId(req);

  if (!managerId) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  req.user = { id: managerId };
  next();
};

// Attaches the manager id when a valid manager session is present but
// never rejects the request (the overview stays reachable as before and
// simply falls back to unscoped statistics without a session)
const attachManager = async (
  req: Request & { user?: { id: string } },
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const managerId = await resolveManagerId(req);

  if (managerId) {
    req.user = { id: managerId };
  }

  next();
};

// Manager Overview Statistics (product stats scoped to the signed-in
// manager's store when a manager session is present)
router.get("/overview", attachManager, getManagerOverview);

// Store assigned to the signed-in manager (used by the Add Product form)
router.get("/store", requireManager, getManagerStore);

// My Store - products of the manager's assigned store
router.get("/products", requireManager, getMyStoreProducts);
router.post("/products", requireManager, addMyStoreProduct);
router.patch("/products/:id", requireManager, updateMyStoreProduct);
router.delete("/products/:id", requireManager, deleteMyStoreProduct);

export default router;
