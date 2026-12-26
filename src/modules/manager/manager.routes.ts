import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import {
  addMyStoreProduct,
  deleteMyStoreProduct,
  getManagerOverview,
  getManagerStore,
  getMyStoreProducts,
  updateMyStoreProduct,
} from "./manager.controller.js";
import ordersRouter from "./orders/orders.routes.js";
import profileRouter from "./profile/profile.routes.js";

const router = Router();
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

interface ManagerSessionUser {
  id: string;
  email?: string;
}

// Resolves the signed-in manager's session user from the session cookie, or null
const resolveManagerSession = async (
  req: Request
): Promise<ManagerSessionUser | null> => {
  try {
    const cookie = req.headers.cookie;

    if (!cookie) return null;

    const response = await fetch(`${webUrl}/api/auth/get-session`, {
      headers: { cookie },
    });

    const session = (await response.json()) as {
      user?: { id?: string; role?: string; email?: string };
    } | null;

    const role =
      typeof session?.user?.role === "string"
        ? session.user.role.trim().toLowerCase()
        : "";

    if (!response.ok || !session?.user?.id || role !== "manager") {
      return null;
    }

    if (ObjectId.isValid(session.user.id)) {
      const managerUser = await db.collection("user").findOne(
        { _id: new ObjectId(session.user.id) },
        { projection: { isActive: 1, role: 1 } }
      );

      if (managerUser?.isActive === false) {
        return null;
      }
    }

    return {
      id: session.user.id,
      ...(session.user.email ? { email: session.user.email } : {}),
    };
  } catch (error) {
    console.error("Manager Auth Error:", error);
    return null;
  }
};

// Verifies the session cookie and only lets signed-in managers through
const requireManager = async (
  req: Request & { user?: ManagerSessionUser },
  res: Response,
  next: NextFunction
): Promise<void> => {
  const manager = await resolveManagerSession(req);

  if (!manager) {
    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
    return;
  }

  req.user = manager;
  next();
};

// Manager Overview Statistics (scoped to the signed-in manager's store)
router.get("/overview", requireManager, getManagerOverview);

// Store assigned to the signed-in manager (used by the Add Product form)
router.get("/store", requireManager, getManagerStore);

// My Store - products of the manager's assigned store
router.get("/products", requireManager, getMyStoreProducts);
router.post("/products", requireManager, addMyStoreProduct);
router.patch("/products/:id", requireManager, updateMyStoreProduct);
router.delete("/products/:id", requireManager, deleteMyStoreProduct);

router.use("/orders", requireManager, ordersRouter);
router.use("/profile", requireManager, profileRouter);

export default router;
