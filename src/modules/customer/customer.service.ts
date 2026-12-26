import { ObjectId, type Filter } from "mongodb";
import {
  orderCollection,
  userCollection,
  type CustomerOrder,
  type CustomerOrderSummary,
  type CustomerOverview,
  type CustomerProfile,
  type CustomerProfileUpdateInput,
  type CustomerRecentOrder,
  type CustomerUser,
} from "./customer.model.js";

export class CustomerServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "CustomerServiceError";
    this.status = status;
  }
}

const isObjectIdString = (value: string): boolean =>
  /^[a-f\d]{24}$/i.test(value);

// Orders belong to the authenticated customer. Support both string ids
// (better-auth user ids) and ObjectId references in the orders collection.
const buildCustomerFilter = (customerId: string): Filter<CustomerOrder> => {
  const clauses: Filter<CustomerOrder>[] = [
    { customerId } as Filter<CustomerOrder>,
    { userId: customerId } as Filter<CustomerOrder>,
  ];

  if (isObjectIdString(customerId)) {
    const objectId = new ObjectId(customerId);
    clauses.push(
      { customerId: objectId } as Filter<CustomerOrder>,
      { userId: objectId } as Filter<CustomerOrder>
    );
  }

  return { $or: clauses };
};

const getRawOrderStatus = (order: CustomerOrder): string =>
  (order.orderStatus ?? order.status ?? "").trim();

const normalizeStatus = (status: string): string =>
  status.trim().toLowerCase().replace(/[_-]+/g, " ");

const PENDING_STATUSES = new Set(["pending"]);
// Existing order statuses use "Cancel". Keep common aliases for compatibility.
const CANCELLED_STATUSES = new Set(["cancel", "cancelled", "canceled"]);
// Existing order statuses end at "Out for Delivery"; treat it as completed
// while also accepting completed/delivered values from older records.
const COMPLETED_STATUSES = new Set([
  "out for delivery",
  "completed",
  "complete",
  "delivered",
]);

// Customers can only cancel orders that have not moved past Pending yet.
const CANCELLABLE_STATUSES = PENDING_STATUSES;

const getOrderAmount = (order: CustomerOrder): number =>
  typeof order.totalAmount === "number" && Number.isFinite(order.totalAmount)
    ? order.totalAmount
    : 0;

const isOrderCancellable = (order: CustomerOrder): boolean =>
  CANCELLABLE_STATUSES.has(normalizeStatus(getRawOrderStatus(order)));

const getOrderDate = (order: CustomerOrder): Date | null =>
  order.createdAt ?? order.updatedAt ?? null;

const getPaymentStatus = (order: CustomerOrder): string =>
  order.paymentStatus?.trim() || "Unpaid";

const isOrderPaid = (order: CustomerOrder): boolean =>
  ["paid", "success", "successful"].includes(
    getPaymentStatus(order).toLowerCase()
  );

const toCustomerOrderSummary = (
  order: CustomerOrder & { _id?: ObjectId }
): CustomerOrderSummary => ({
  orderId: order._id ? String(order._id) : "",
  orderNumber: order.orderNumber ?? "",
  storeName: order.storeName ?? "",
  createdAt: getOrderDate(order),
  totalAmount: getOrderAmount(order),
  paymentStatus: getPaymentStatus(order),
  orderStatus: getRawOrderStatus(order) || "Pending",
  canCancel: isOrderCancellable(order) && !isOrderPaid(order),
});

export const getCustomerOverview = async (
  customerId: string
): Promise<CustomerOverview> => {
  const match = buildCustomerFilter(customerId);
  const normalizedStatusExpr = {
    $trim: {
      input: {
        $toLower: {
          $ifNull: ["$orderStatus", { $ifNull: ["$status", ""] }],
        },
      },
    },
  };

  const [statsAgg, recentOrdersDocs] = await Promise.all([
    orderCollection
      .aggregate<{
        _id: null;
        totalOrders: number;
        pendingOrders: number;
        completedOrders: number;
        cancelledOrders: number;
        totalSpending: number;
      }>([
        { $match: match },
        { $addFields: { normalizedStatus: normalizedStatusExpr } },
        {
          $group: {
            _id: null,
            totalOrders: { $sum: 1 },
            pendingOrders: {
              $sum: { $cond: [{ $eq: ["$normalizedStatus", "pending"] }, 1, 0] },
            },
            completedOrders: {
              $sum: {
                $cond: [
                  {
                    $in: [
                      "$normalizedStatus",
                      ["out for delivery", "completed", "complete", "delivered"],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            cancelledOrders: {
              $sum: {
                $cond: [
                  { $in: ["$normalizedStatus", ["cancel", "cancelled", "canceled"]] },
                  1,
                  0,
                ],
              },
            },
            totalSpending: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      {
                        $not: [
                          {
                            $in: [
                              "$normalizedStatus",
                              ["cancel", "cancelled", "canceled"],
                            ],
                          },
                        ],
                      },
                      {
                        $in: [
                          {
                            $toLower: {
                              $trim: { input: { $ifNull: ["$paymentStatus", ""] } },
                            },
                          },
                          ["paid", "success", "successful"],
                        ],
                      },
                    ],
                  },
                  { $ifNull: ["$totalAmount", 0] },
                  0,
                ],
              },
            },
          },
        },
      ])
      .toArray(),

    orderCollection
      .find(match)
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .toArray(),
  ]);

  const stats = statsAgg[0];
  const recentOrders: CustomerRecentOrder[] = recentOrdersDocs.map((order) => {
    const orderId = order._id ? String(order._id) : "";
    const status = getRawOrderStatus(order);
    const createdAt = getOrderDate(order);

    return {
      _id: orderId,
      orderId,
      orderNumber: order.orderNumber ?? "",
      createdAt,
      date: createdAt,
      totalAmount: getOrderAmount(order),
      orderStatus: status,
      status,
      ...(order.paymentStatus ? { paymentStatus: order.paymentStatus } : {}),
    };
  });

  return {
    totalOrders: stats?.totalOrders ?? 0,
    pendingOrders: stats?.pendingOrders ?? 0,
    completedOrders: stats?.completedOrders ?? 0,
    cancelledOrders: stats?.cancelledOrders ?? 0,
    totalSpending: stats?.totalSpending ?? 0,
    recentOrders,
  };
};

export const getCustomerOrders = async (
  customerId: string
): Promise<CustomerOrderSummary[]> => {
  if (!customerId) {
    throw new CustomerServiceError("Unauthorized", 401);
  }

  const orders = await orderCollection
    .find(buildCustomerFilter(customerId))
    .sort({ createdAt: -1, _id: -1 })
    .toArray();

  return orders.map((order) => toCustomerOrderSummary(order));
};

const buildCancellableStatusFilter = (): Filter<CustomerOrder> =>
  ({
    $and: [
      {
        $or: [
          { orderStatus: { $regex: /^pending$/i } },
          {
            orderStatus: { $exists: false },
            status: { $regex: /^pending$/i },
          },
          { orderStatus: null, status: { $regex: /^pending$/i } },
        ],
      },
      {
        $or: [
          { paymentStatus: { $exists: false } },
          { paymentStatus: null },
          { paymentStatus: { $not: { $regex: /^(paid|success|successful)$/i } } },
        ],
      },
    ],
  }) as Filter<CustomerOrder>;

export const cancelCustomerOrder = async (
  customerId: string,
  orderId: string
): Promise<CustomerOrderSummary> => {
  if (!customerId) {
    throw new CustomerServiceError("Unauthorized", 401);
  }

  const trimmedOrderId = typeof orderId === "string" ? orderId.trim() : "";

  if (!isObjectIdString(trimmedOrderId)) {
    throw new CustomerServiceError("Order not found", 404);
  }

  const objectId = new ObjectId(trimmedOrderId);
  const ownershipFilter = buildCustomerFilter(customerId);

  const updatedOrder = await orderCollection.findOneAndUpdate(
    {
      $and: [
        { _id: objectId },
        ownershipFilter,
        buildCancellableStatusFilter(),
      ],
    } as Filter<CustomerOrder>,
    {
      $set: {
        orderStatus: "Cancel",
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );

  if (!updatedOrder) {
    const existingOrder = await orderCollection.findOne({
      $and: [{ _id: objectId }, ownershipFilter],
    } as Filter<CustomerOrder>);

    if (!existingOrder) {
      throw new CustomerServiceError("Order not found", 404);
    }

    throw new CustomerServiceError(
      "This order can no longer be cancelled",
      409
    );
  }

  return toCustomerOrderSummary(updatedOrder);
};

const buildCustomerUserFilter = (customerId: string): Filter<CustomerUser> => {
  if (isObjectIdString(customerId)) {
    return { _id: new ObjectId(customerId), role: "customer" };
  }

  return { _id: customerId as unknown as ObjectId, role: "customer" };
};

const toCustomerProfile = (
  user: CustomerUser & { _id?: ObjectId }
): CustomerProfile => ({
  id: user._id ? String(user._id) : "",
  name: user.name?.trim() ?? "",
  email: user.email?.trim() ?? "",
  phone: (user.phone ?? user.contactNumber ?? "").trim(),
  image: user.image?.trim() ?? "",
  role: user.role ?? "customer",
  createdAt: user.createdAt ?? null,
  updatedAt: user.updatedAt ?? null,
});

export const getCustomerProfile = async (
  customerId: string
): Promise<CustomerProfile | null> => {
  if (!customerId) {
    throw new CustomerServiceError("Unauthorized", 401);
  }

  const user = await userCollection.findOne(
    buildCustomerUserFilter(customerId)
  );

  return user ? toCustomerProfile(user) : null;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+()\d\s-]+$/;
const MAX_EMAIL_LENGTH = 254;
const MAX_IMAGE_LENGTH = 100_000;

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const validateProfileUpdates = (
  input: CustomerProfileUpdateInput
): CustomerProfileUpdateInput => {
  const updates: CustomerProfileUpdateInput = {};

  if (input.name !== undefined) {
    const name = input.name.trim();

    if (!name) {
      throw new CustomerServiceError("Name is required");
    }

    if (name.length < 2 || name.length > 100) {
      throw new CustomerServiceError(
        "Name must be between 2 and 100 characters"
      );
    }

    updates.name = name;
  }

  if (input.email !== undefined) {
    const email = input.email.trim().toLowerCase();

    if (!email) {
      throw new CustomerServiceError("Email is required");
    }

    if (email.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(email)) {
      throw new CustomerServiceError("Please enter a valid email address");
    }

    updates.email = email;
  }

  if (input.phone !== undefined) {
    const phone = input.phone.trim();

    if (phone) {
      const digits = phone.replace(/\D/g, "");

      if (
        phone.length > 25 ||
        !PHONE_PATTERN.test(phone) ||
        digits.length < 7 ||
        digits.length > 15
      ) {
        throw new CustomerServiceError("Please enter a valid contact number");
      }
    }

    updates.phone = phone;
  }

  if (input.image !== undefined) {
    const image = input.image.trim();

    if (image) {
      if (image.length > MAX_IMAGE_LENGTH) {
        throw new CustomerServiceError("Profile image URL is too long");
      }

      let url: URL;

      try {
        url = new URL(image);
      } catch {
        throw new CustomerServiceError(
          "Please enter a valid profile image URL"
        );
      }

      const protocol = url.protocol.toLowerCase();

      if (!["http:", "https:", "data:"].includes(protocol)) {
        throw new CustomerServiceError(
          "Profile image must be an http(s) or data URL"
        );
      }

      if (protocol === "data:" && !/^data:image\//i.test(image)) {
        throw new CustomerServiceError("Profile image must be an image");
      }
    }

    updates.image = image;
  }

  if (Object.keys(updates).length === 0) {
    throw new CustomerServiceError("No profile changes provided");
  }

  return updates;
};

export const updateCustomerProfile = async (
  customerId: string,
  input: CustomerProfileUpdateInput
): Promise<CustomerProfile> => {
  if (!customerId) {
    throw new CustomerServiceError("Unauthorized", 401);
  }

  const updates = validateProfileUpdates(input);
  const existingUser = await userCollection.findOne(
    buildCustomerUserFilter(customerId)
  );

  if (!existingUser?._id) {
    throw new CustomerServiceError("Customer profile not found", 404);
  }

  if (updates.email !== undefined) {
    const duplicateEmail = await userCollection.findOne({
      _id: { $ne: existingUser._id },
      email: { $regex: `^${escapeRegExp(updates.email)}$`, $options: "i" },
    } as Filter<CustomerUser>);

    if (duplicateEmail) {
      throw new CustomerServiceError(
        "An account with this email already exists",
        409
      );
    }
  }

  try {
    const updatedUser = await userCollection.findOneAndUpdate(
      { _id: existingUser._id, role: "customer" },
      {
        $set: {
          ...updates,
          // Keep the legacy contact field in sync if it existed on the doc.
          ...(updates.phone !== undefined &&
          existingUser.contactNumber !== undefined
            ? { contactNumber: updates.phone }
            : {}),
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" }
    );

    if (!updatedUser) {
      throw new CustomerServiceError("Customer profile not found", 404);
    }

    return toCustomerProfile(updatedUser);
  } catch (error) {
    if (error instanceof CustomerServiceError) {
      throw error;
    }

    if ((error as { code?: number }).code === 11000) {
      throw new CustomerServiceError(
        "An account with this email already exists",
        409
      );
    }

    throw error;
  }
};
