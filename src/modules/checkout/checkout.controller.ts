import type { Request, Response } from "express";
import checkoutService, { CheckoutError } from "./checkout.service.js";
import type {
  CheckoutApiResponse,
  CheckoutOrderDto,
  CheckoutSessionResult,
} from "./checkout.model.js";

interface AuthRequest extends Request {
  user?: {
    id: string;
  };
}

const getRouteParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

const sendError = (res: Response, error: unknown): void => {
  const status = error instanceof CheckoutError ? error.status : 500;
  const message =
    error instanceof CheckoutError
      ? error.message
      : "Failed to process checkout request";

  if (status >= 500) {
    console.error("Checkout Error:", error);
  }

  res.status(status).json({
    success: false,
    message,
  });
};

// POST /customer/checkout/session
const createCheckoutSession = async (
  req: AuthRequest,
  res: Response<CheckoutApiResponse<CheckoutSessionResult>>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const result = await checkoutService.createCheckoutSession(
      customerId,
      req.body
    );

    res.status(201).json({
      success: true,
      message: "Checkout session created successfully",
      data: result,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// GET /customer/checkout/session/:sessionId
const getCheckoutOrderBySession = async (
  req: AuthRequest,
  res: Response<CheckoutApiResponse<CheckoutOrderDto>>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const sessionId = getRouteParam(req.params.sessionId);
    const order = await checkoutService.getCheckoutOrderBySession(
      customerId,
      sessionId
    );

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found for this checkout session",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Order retrieved successfully",
      data: order,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// GET /customer/checkout/orders/:orderId
const getCheckoutOrderById = async (
  req: AuthRequest,
  res: Response<CheckoutApiResponse<CheckoutOrderDto>>
): Promise<void> => {
  try {
    const customerId = req.user?.id;

    if (!customerId) {
      res.status(401).json({
        success: false,
        message: "Unauthorized",
      });
      return;
    }

    const orderId = getRouteParam(req.params.orderId);
    const order = await checkoutService.getCheckoutOrderById(
      customerId,
      orderId
    );

    if (!order) {
      res.status(404).json({
        success: false,
        message: "Order not found",
      });
      return;
    }

    res.status(200).json({
      success: true,
      message: "Order retrieved successfully",
      data: order,
    });
  } catch (error) {
    sendError(res, error);
  }
};

// POST /payments/webhook - Stripe calls this endpoint directly. It is mounted
// before express.json() so the raw body is available for signature checks.
const stripeWebhook = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const signatureHeader = req.headers["stripe-signature"];
    const signature = Array.isArray(signatureHeader)
      ? signatureHeader[0]
      : signatureHeader;

    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === "string" || req.body instanceof Uint8Array
            ? req.body
            : ""
        );

    if (rawBody.length === 0) {
      throw new CheckoutError("Missing Stripe webhook payload", 400);
    }

    await checkoutService.handleStripeWebhook(rawBody, signature);

    res.status(200).json({ received: true });
  } catch (error) {
    const isCheckoutError = error instanceof CheckoutError;
    const status = isCheckoutError ? error.status : 500;

    if (status >= 500) {
      console.error("Stripe Webhook Error:", error);
    }

    res.status(status).json({
      success: false,
      message: isCheckoutError
        ? error.message
        : "Failed to process Stripe webhook",
    });
  }
};

export default {
  createCheckoutSession,
  getCheckoutOrderBySession,
  getCheckoutOrderById,
  stripeWebhook,
};
