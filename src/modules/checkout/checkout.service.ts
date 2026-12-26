import { randomBytes } from "node:crypto";
import { ObjectId, type Filter } from "mongodb";
import Stripe from "stripe";
import cartService from "../cart/cart.service.js";
import { CartCollection } from "../cart/cart.model.js";
import {
  ordersCollection,
  transactionsCollection,
  type CheckoutDeliveryInput,
  type CheckoutItem,
  type CheckoutOrder,
  type CheckoutOrderDto,
  type CheckoutSessionResult,
} from "./checkout.model.js";

const CHECKOUT_CURRENCY = "bdt";
const DEFAULT_WEB_URL = "http://localhost:3000";

export class CheckoutError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CheckoutError";
    this.status = status;
  }
}

let stripeClient: Stripe | null = null;

const getStripe = (): Stripe => {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();

  if (!secretKey) {
    throw new CheckoutError(
      "Stripe is not configured. Add STRIPE_SECRET_KEY to the API environment.",
      503
    );
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }

  return stripeClient;
};

const getWebUrl = (): string =>
  (process.env.WEB_URL?.trim() || DEFAULT_WEB_URL).replace(/\/+$/, "");

const isObjectIdString = (value: string): boolean =>
  /^[a-f\d]{24}$/i.test(value);

const validateDelivery = (input: CheckoutDeliveryInput | undefined) => {
  if (!input || typeof input !== "object") {
    throw new CheckoutError("Delivery details are required");
  }

  const customerName =
    typeof input.customerName === "string" ? input.customerName.trim() : "";

  if (!customerName) {
    throw new CheckoutError("Customer name is required");
  }

  if (customerName.length < 2 || customerName.length > 100) {
    throw new CheckoutError(
      "Customer name must be between 2 and 100 characters"
    );
  }

  const contactNumber =
    typeof input.contactNumber === "string" ? input.contactNumber.trim() : "";

  if (!contactNumber) {
    throw new CheckoutError("Contact number is required");
  }

  const digits = contactNumber.replace(/\D/g, "");

  if (
    !/^[+()\d\s-]+$/.test(contactNumber) ||
    digits.length < 7 ||
    digits.length > 15
  ) {
    throw new CheckoutError("Please enter a valid contact number");
  }

  const deliveryAddress =
    typeof input.deliveryAddress === "string"
      ? input.deliveryAddress.trim()
      : "";

  if (!deliveryAddress) {
    throw new CheckoutError("Delivery address is required");
  }

  if (deliveryAddress.length < 5 || deliveryAddress.length > 500) {
    throw new CheckoutError(
      "Delivery address must be between 5 and 500 characters"
    );
  }

  return { customerName, contactNumber, deliveryAddress };
};

const createOrderNumber = (): string => {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");

  return `GB-${stamp}-${randomBytes(3).toString("hex").toUpperCase()}`;
};

// Amounts always come from the backend cart summary, never from the client.
const toStripeLineItems = (
  items: CheckoutItem[]
): Stripe.Checkout.SessionCreateParams.LineItem[] =>
  items.map((item) => {
    const unitAmount = Math.round(item.price * 100);

    if (!Number.isFinite(unitAmount) || unitAmount <= 0) {
      throw new CheckoutError("One or more cart items have an invalid price");
    }

    return {
      quantity: item.quantity,
      price_data: {
        currency: CHECKOUT_CURRENCY,
        unit_amount: unitAmount,
        product_data: {
          name: item.name || "GreenBasket product",
          ...(item.storeName ? { description: item.storeName } : {}),
        },
      },
    };
  });

// Create an Unpaid order and a Stripe Checkout Session for the customer's cart.
const createCheckoutSession = async (
  customerId: string,
  input: CheckoutDeliveryInput | undefined
): Promise<CheckoutSessionResult> => {
  if (!customerId) {
    throw new CheckoutError("Unauthorized", 401);
  }

  const delivery = validateDelivery(input);
  const cart = await cartService.getMyCart(customerId);

  if (cart.items.length === 0) {
    throw new CheckoutError("Your cart is empty", 400);
  }

  const lineItems = toStripeLineItems(cart.items);
  const totalAmount = Math.round((cart.totalPrice + Number.EPSILON) * 100) / 100;

  if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
    throw new CheckoutError("Your cart total must be greater than zero");
  }

  const now = new Date();
  const storeName = cart.items.find((item) => item.storeName)?.storeName;
  const order: CheckoutOrder = {
    orderNumber: createOrderNumber(),
    customerId,
    ...delivery,
    items: cart.items.map((item) => ({
      productId: item.productId,
      name: item.name,
      image: item.image,
      storeName: item.storeName,
      ...(item.unit ? { unit: item.unit } : {}),
      price: item.price,
      originalPrice: item.originalPrice,
      quantity: item.quantity,
      lineTotal: item.lineTotal,
    })),
    totalQuantity: cart.totalQuantity,
    subtotal: totalAmount,
    totalAmount,
    paymentStatus: "Unpaid",
    paymentMethod: "Stripe",
    stripeTransactionId: null,
    paymentTime: null,
    orderStatus: "Pending",
    ...(storeName ? { storeName } : {}),
    createdAt: now,
    updatedAt: now,
  };

  const insertResult = await ordersCollection.insertOne(order);
  const orderId = insertResult.insertedId;
  const webUrl = getWebUrl();
  let stripeSessionId: string | null = null;

  try {
    const session = await getStripe().checkout.sessions.create({
      mode: "payment",
      line_items: lineItems,
      client_reference_id: customerId,
      success_url: `${webUrl}/dashboard/customer/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${webUrl}/dashboard/customer/cancel?order_id=${orderId.toHexString()}`,
      metadata: {
        orderId: orderId.toHexString(),
        orderNumber: order.orderNumber,
        customerId,
      },
      payment_intent_data: {
        metadata: {
          orderId: orderId.toHexString(),
          orderNumber: order.orderNumber,
          customerId,
        },
      },
    });

    stripeSessionId = session.id;

    if (!session.url) {
      throw new CheckoutError(
        "Stripe did not return a checkout URL. Please try again.",
        502
      );
    }

    await ordersCollection.updateOne(
      { _id: orderId },
      {
        $set: {
          stripeSessionId: session.id,
          updatedAt: new Date(),
        },
      }
    );

    return {
      checkoutUrl: session.url,
      sessionId: session.id,
      orderId: orderId.toHexString(),
      orderNumber: order.orderNumber,
      totalAmount,
    };
  } catch (error) {
    if (stripeSessionId) {
      // The Stripe session exists, so keep the order and save the session id
      // for the webhook in case a later update failed.
      try {
        await ordersCollection.updateOne(
          { _id: orderId },
          {
            $set: {
              stripeSessionId,
              updatedAt: new Date(),
            },
          }
        );
      } catch (updateError) {
        console.error("Checkout Session Persistence Error:", updateError);
      }
    } else {
      // No Stripe session was created, so the customer can never pay this
      // order; remove it instead of leaving an orphaned unpaid order.
      await ordersCollection.deleteOne({ _id: orderId });
    }

    if (error instanceof CheckoutError) {
      throw error;
    }

    console.error("Stripe Checkout Session Error:", error);

    throw new CheckoutError(
      "Unable to start checkout. Please try again.",
      502
    );
  }
};

const getPaymentIntentId = (
  session: Stripe.Checkout.Session
): string | null => {
  if (typeof session.payment_intent === "string") {
    return session.payment_intent;
  }

  if (
    session.payment_intent &&
    typeof session.payment_intent === "object" &&
    typeof session.payment_intent.id === "string"
  ) {
    return session.payment_intent.id;
  }

  return null;
};

const buildOrderLookupFilter = (
  session: Stripe.Checkout.Session
): Filter<CheckoutOrder> => {
  const clauses: Filter<CheckoutOrder>[] = [{ stripeSessionId: session.id }];
  const metadataOrderId = session.metadata?.orderId;

  if (metadataOrderId && isObjectIdString(metadataOrderId)) {
    clauses.push({ _id: new ObjectId(metadataOrderId) });
  }

  return clauses.length === 1 ? clauses[0] : { $or: clauses };
};

// Marks the order Paid, records the Stripe transaction and only then clears
// the purchased cart lines. Safe to call multiple times for the same session.
const fulfillCheckoutSession = async (
  session: Stripe.Checkout.Session,
  paidAt: Date
): Promise<boolean> => {
  if (session.payment_status !== "paid") {
    return false;
  }

  const order = await ordersCollection.findOne(buildOrderLookupFilter(session));

  if (!order?._id) {
    console.warn(
      `Stripe webhook: no order found for Checkout Session ${session.id}`
    );
    return false;
  }

  const paymentTime = Number.isNaN(paidAt.getTime()) ? new Date() : paidAt;
  const transactionId = getPaymentIntentId(session) ?? session.id;

  if (order.paymentStatus !== "Paid") {
    const result = await ordersCollection.updateOne(
      { _id: order._id, paymentStatus: { $ne: "Paid" } },
      {
        $set: {
          paymentStatus: "Paid",
          stripeSessionId: session.id,
          stripeTransactionId: transactionId,
          paymentTime,
          updatedAt: paymentTime,
          ...(order.orderStatus === "Cancel" ? { orderStatus: "Pending" } : {}),
        },
      }
    );

    // If another request won the race, continue to ensure side effects exist.
    if (result.modifiedCount === 0 && result.matchedCount === 0) {
      return true;
    }
  }

  await transactionsCollection.updateOne(
    { transactionId },
    {
      $setOnInsert: {
        transactionId,
        orderId: order._id,
        customerId: isObjectIdString(order.customerId)
          ? new ObjectId(order.customerId)
          : order.customerId,
        amount: order.totalAmount,
        status: "Success",
      },
      $set: {
        updatedAt: paymentTime,
      },
    },
    { upsert: true }
  );

  // Cart is cleared only after Stripe confirms a successful payment.
  // Remove only the purchased product lines so items added after checkout remain.
  const purchasedProductIds = (order.items ?? [])
    .map((item) => item.productId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);

  if (purchasedProductIds.length > 0) {
    const productVariants: Array<ObjectId | string> = [];
    for (const id of purchasedProductIds) {
      productVariants.push(id);
      if (isObjectIdString(id)) {
        productVariants.push(new ObjectId(id));
      }
    }

    await CartCollection.deleteMany({
      userId: order.customerId,
      productId: { $in: productVariants as unknown as ObjectId[] },
    } as unknown as Filter<{ userId: string; productId: ObjectId }>);
  } else {
    await CartCollection.deleteMany({ userId: order.customerId });
  }

  return true;
};

const markCheckoutFailed = async (
  session: Stripe.Checkout.Session
): Promise<void> => {
  const order = await ordersCollection.findOne(buildOrderLookupFilter(session));

  if (!order?._id || order.paymentStatus === "Paid") {
    return;
  }

  await ordersCollection.updateOne(
    { _id: order._id, paymentStatus: { $ne: "Paid" } },
    {
      $set: {
        orderStatus: "Cancel",
        updatedAt: new Date(),
      },
    }
  );
};

const toOrderDto = (order: CheckoutOrder): CheckoutOrderDto => ({
  orderId: order._id ? String(order._id) : "",
  orderNumber: order.orderNumber,
  customerName: order.customerName,
  contactNumber: order.contactNumber,
  deliveryAddress: order.deliveryAddress,
  items: order.items ?? [],
  totalQuantity: order.totalQuantity,
  subtotal: order.subtotal,
  totalAmount: order.totalAmount,
  paymentStatus: order.paymentStatus,
  orderStatus: order.orderStatus,
  stripeTransactionId: order.stripeTransactionId ?? null,
  paymentTime: order.paymentTime ?? null,
  createdAt: order.createdAt,
});

// Fetch the customer's order for a Checkout Session. If the webhook has not
// arrived yet, verify the session directly with Stripe so success is never
// missed because of a delayed webhook.
const getCheckoutOrderBySession = async (
  customerId: string,
  sessionId: string
): Promise<CheckoutOrderDto | null> => {
  if (!customerId) {
    throw new CheckoutError("Unauthorized", 401);
  }

  const trimmedSessionId = typeof sessionId === "string" ? sessionId.trim() : "";

  if (!trimmedSessionId) {
    throw new CheckoutError("Checkout session ID is required");
  }

  let order = await ordersCollection.findOne({
    stripeSessionId: trimmedSessionId,
    customerId,
  });

  if (!order) {
    return null;
  }

  if (order.paymentStatus !== "Paid") {
    try {
      const session = await getStripe().checkout.sessions.retrieve(
        trimmedSessionId
      );

      if (
        session.client_reference_id === customerId ||
        session.metadata?.customerId === customerId
      ) {
        await fulfillCheckoutSession(session, new Date());
        order =
          (await ordersCollection.findOne({ _id: order._id, customerId })) ??
          order;
      }
    } catch (error) {
      // The webhook remains the source of truth if verification is unavailable.
      console.error("Stripe Checkout Verification Error:", error);
    }
  }

  return toOrderDto(order);
};

const getCheckoutOrderById = async (
  customerId: string,
  orderId: string
): Promise<CheckoutOrderDto | null> => {
  if (!customerId) {
    throw new CheckoutError("Unauthorized", 401);
  }

  if (!isObjectIdString(orderId)) {
    throw new CheckoutError("Invalid order ID");
  }

  const order = await ordersCollection.findOne({
    _id: new ObjectId(orderId),
    customerId,
  });

  return order ? toOrderDto(order) : null;
};

const handleStripeWebhook = async (
  rawBody: Buffer,
  signature: string | undefined
): Promise<void> => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!webhookSecret) {
    throw new CheckoutError(
      "Stripe webhook is not configured. Add STRIPE_WEBHOOK_SECRET to the API environment.",
      503
    );
  }

  if (!signature) {
    throw new CheckoutError("Missing Stripe signature", 400);
  }

  let event: Stripe.Event;

  try {
    event = getStripe().webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret
    );
  } catch (error) {
    console.error("Stripe Webhook Signature Error:", error);
    throw new CheckoutError("Invalid Stripe webhook signature", 400);
  }

  const eventTime = new Date(event.created * 1000);

  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      await fulfillCheckoutSession(
        event.data.object as Stripe.Checkout.Session,
        eventTime
      );
      break;
    }

    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      await markCheckoutFailed(event.data.object as Stripe.Checkout.Session);
      break;
    }

    default:
      break;
  }
};

export default {
  createCheckoutSession,
  getCheckoutOrderBySession,
  getCheckoutOrderById,
  handleStripeWebhook,
};
