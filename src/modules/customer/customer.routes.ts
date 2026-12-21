import {
  Router,
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";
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
const webUrl = (
  process.env.WEB_URL ||
  process.env.FRONTEND_URL ||
  process.env.APP_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");

interface CustomerSessionUser {
  id: string;
}

type SessionUser = { id?: string; role?: string };

const parseCookieValue = (
  cookieHeader: string,
  name: string
): string | null => {
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawKey, ...rest] = part.split("=");
    if (!rawKey) continue;
    if (rawKey.trim() === name) {
      const value = rest.join("=").trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
};

const getSessionToken = (cookieHeader: string): string | null => {
  // Better Auth uses "__Secure-" prefix on HTTPS/production and the plain name
  // in local development.
  return (
    parseCookieValue(cookieHeader, "__Secure-better-auth.session_token") ||
    parseCookieValue(cookieHeader, "better-auth.session_token")
  );
};

const resolveCustomerFromSession = (session: {
  user?: SessionUser;
} | null): CustomerSessionUser | null => {
  if (
    !session?.user?.id ||
    session.user.role?.toLowerCase() !== "customer"
  ) {
    return null;
  }

  return { id: session.user.id };
};

const verifySessionViaWeb = async (
  cookie: string
): Promise<CustomerSessionUser | null> => {
  const response = await fetch(`${webUrl}/api/auth/get-session`, {
    headers: { cookie },
    cache: "no-store",
  });

  if (!response.ok) {
    return null;
  }

  const session = (await response.json()) as { user?: SessionUser } | null;
  return resolveCustomerFromSession(session);
};

const toObjectId = (value: string): ObjectId | null => {
  if (!/^[a-f\d]{24}$/i.test(value)) return null;
  try {
    return new ObjectId(value);
  } catch {
    return null;
  }
};

const verifySessionViaDb = async (
  cookie: string
): Promise<CustomerSessionUser | null> => {
  const rawToken = getSessionToken(cookie);
  if (!rawToken) return null;

  // Better Auth may sign cookie values as "<token>.<signature>". The DB stores
  // the session token itself, so try both forms.
  const candidates = [rawToken];
  const dotIndex = rawToken.lastIndexOf(".");
  if (dotIndex > 0) {
    candidates.push(rawToken.slice(0, dotIndex));
  }

  const sessionCollection = db.collection<{
    token?: string;
    userId?: string | ObjectId;
    expiresAt?: Date | string;
  }>("session");
  const userCollection = db.collection<{
    _id?: string | ObjectId;
    role?: string;
  }>("user");

  const now = new Date();

  for (const token of candidates) {
    const session = await sessionCollection.findOne({ token });
    if (!session?.userId) continue;

    if (session.expiresAt) {
      const expiresAt = new Date(session.expiresAt);
      if (!Number.isNaN(expiresAt.getTime()) && expiresAt <= now) {
        continue;
      }
    }

    const userIdValue =
      typeof session.userId === "string"
        ? session.userId
        : String(session.userId);

    const userObjectId = toObjectId(userIdValue);
    const user = await userCollection.findOne(
      (userObjectId
        ? { _id: userObjectId }
        : { _id: userIdValue }) as Record<string, unknown>
    );

    if (!user) continue;

    const role = typeof user.role === "string" ? user.role.toLowerCase() : "";
    if (role !== "customer") return null;

    return { id: String(user._id ?? userIdValue) };
  }

  return null;
};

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

    // Primary: ask the web app's Better Auth endpoint to resolve the session
    // (preserves the existing auth flow). Fallback: resolve the session from
    // the shared MongoDB when the web endpoint is unreachable/misconfigured in
    // production.
    let customer: CustomerSessionUser | null = null;

    try {
      customer = await verifySessionViaWeb(cookie);
    } catch (error) {
      console.error("Customer Auth web verification failed:", error);
    }

    if (!customer) {
      try {
        customer = await verifySessionViaDb(cookie);
      } catch (error) {
        console.error("Customer Auth DB verification failed:", error);
      }
    }

    if (!customer) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    req.user = customer;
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
