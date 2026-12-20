import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import {
  cancelCustomerOrder,
  customerOverview,
  getCustomerOrders,
  getCustomerProfile,
  updateCustomerProfile,
} from "./customer.controller.js";
import cartRouter from "../cart/cart.routes.js";
import checkoutRouter from "../checkout/checkout.routes.js";

const customerRouter = Router();
const webUrl = process.env.WEB_URL ?? "http://localhost:3000";

interface CustomerSessionUser {
  id: string;
}

// Resolves the signed-in customer from the better-auth session cookie.
const requireCustomer = async (
  req: Request & { user?: CustomerSessionUser },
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
      session.user.role?.toLowerCase() !== "customer"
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
    console.error("Customer Auth Error:", error);

    res.status(401).json({
      success: false,
      message: "Unauthorized",
    });
  }
};

customerRouter.use(requireCustomer);

customerRouter.get("/overview", customerOverview);
customerRouter.get("/orders", getCustomerOrders);
customerRouter.patch("/orders/:orderId/cancel", cancelCustomerOrder);
customerRouter.get("/profile", getCustomerProfile);
customerRouter.patch("/profile", updateCustomerProfile);
customerRouter.use("/cart", cartRouter);
customerRouter.use("/checkout", checkoutRouter);

export default customerRouter;
