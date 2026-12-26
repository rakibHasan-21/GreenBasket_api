
import { randomBytes, scrypt } from "node:crypto";
import { ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.js";
import { AdminProfileUpdateInput, AdminStats, RevenueDocument, StoreManager, TransactionResponse } from "./admin.model.js";

export class AdminServiceError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AdminServiceError";
    this.status = status;
  }
}

export interface CreateManagerInput {
  name: string;
  email: string;
  password: string;
  storeId?: string;
  storeName?: string;
  image?: string;
  phone?: string;
}

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const derivePasswordKey = (
  password: string,
  salt: string
): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(
      password.normalize("NFKC"),
      salt,
      64,
      { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      }
    );
  });

// Matches Better Auth's credential password hash format so the created
// manager can sign in through the existing authentication flow.
const hashManagerPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(16).toString("hex");
  const key = await derivePasswordKey(password, salt);
  return `${salt}:${key.toString("hex")}`;
};

export const createManagerService = async (
  input: CreateManagerInput
): Promise<StoreManager> => {
  const database = db;
  const usersCollection = database.collection("user");
  const accountsCollection = database.collection("account");
  const normalizedEmail = input.email.trim().toLowerCase();

  const existingUser = await usersCollection.findOne({
    email: {
      $regex: `^${escapeRegExp(normalizedEmail)}$`,
      $options: "i",
    },
  });

  if (existingUser) {
    const existingRole =
      typeof existingUser.role === "string"
        ? existingUser.role.trim().toLowerCase()
        : "";

    throw new AdminServiceError(
      existingRole === "manager"
        ? "A manager account with this email already exists"
        : "An account with this email already exists",
      409
    );
  }

  const passwordHash = await hashManagerPassword(input.password);
  const now = new Date();
  const userId = new ObjectId();

  const userDocument: Record<string, unknown> = {
    _id: userId,
    name: input.name.trim(),
    email: normalizedEmail,
    emailVerified: false,
    role: "manager",
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };

  const storeId = input.storeId?.trim();
  const storeName = input.storeName?.trim();
  const image = input.image?.trim();
  const phone = input.phone?.trim();

  if (storeId) userDocument.storeId = storeId;
  if (storeName) userDocument.storeName = storeName;
  if (image) userDocument.image = image;
  if (phone) userDocument.phone = phone;

  try {
    await usersCollection.insertOne(userDocument);
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      throw new AdminServiceError(
        "An account with this email already exists",
        409
      );
    }

    throw error;
  }

  try {
    await accountsCollection.insertOne({
      _id: new ObjectId(),
      userId,
      accountId: String(userId),
      providerId: "credential",
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    // Roll back the user if the credential account could not be saved so a
    // failed creation never leaves a half-created manager behind.
    await usersCollection.deleteOne({ _id: userId });
    throw error;
  }

  // Return the inserted document directly. A post-insert read is unnecessary
  // and could turn an already-successful creation into a 500 response.
  return userDocument as unknown as StoreManager;
};

export const getAdminStatsService = async (): Promise<AdminStats> => {
  const database = db;

  let collectionNames: Set<string> | null = null;
  try {
    const collections = await database
      .listCollections({}, { nameOnly: true })
      .toArray();
    collectionNames = new Set(collections.map((item) => item.name));
  } catch {
    collectionNames = null;
  }

  const getCollection = (defaultName: string, aliases: string[]) => {
    const name =
      collectionNames &&
      (aliases.find((alias) => collectionNames?.has(alias)) ?? defaultName);
    return database.collection(name || defaultName);
  };

  const usersCollection = getCollection("users", ["user", "users"]);
  const storesCollection = getCollection("stores", [
    "stores",
    "Stores",
    "store",
    "Store",
  ]);
  const productsCollection = getCollection("products", [
    "Product",
    "products",
    "Products",
    "product",
  ]);
  const ordersCollection = getCollection("orders", [
    "orders",
    "Orders",
    "order",
    "Order",
  ]);
  const transactionsCollection = getCollection("transactions", [
    "transactions",
    "Transactions",
    "transaction",
    "Transaction",
    "payments",
    "Payments",
    "payment",
    "Payment",
  ]);

  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));

  const [
    userRoleStats,
    totalStores,
    totalProducts,
    orderStatusAgg,
    revenueAgg,
    monthlySalesAgg,
  ] = await Promise.all([
    usersCollection
      .aggregate<{ _id: string; count: number }>([
        {
          $group: {
            _id: { $toLower: { $ifNull: ["$role", "unknown"] } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),

    storesCollection.countDocuments(),

    productsCollection.countDocuments(),

    ordersCollection
      .aggregate<{ _id: string; count: number }>([
        {
          $addFields: {
            normalizedStatus: {
              $trim: {
                input: {
                  $toLower: {
                    $ifNull: ["$orderStatus", { $ifNull: ["$status", "unknown"] }],
                  },
                },
              },
            },
          },
        },
        {
          $group: {
            _id: "$normalizedStatus",
            count: { $sum: 1 },
          },
        },
        { $sort: { count: -1 } },
      ])
      .toArray(),

    transactionsCollection
      .aggregate<{ _id: null; totalRevenue: number }>([
        {
          $match: {
            $or: [
              { status: { $regex: /^success(ful)?$/i } },
              { paymentStatus: { $regex: /^success(ful)?$/i } },
              { status: { $regex: /^paid$/i } },
              { paymentStatus: { $regex: /^paid$/i } },
            ],
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: { $sum: { $ifNull: ["$amount", 0] } },
          },
        },
      ])
      .toArray(),

    transactionsCollection
      .aggregate<{ _id: string; revenue: number; orders: number }>([
        {
          $match: {
            $or: [
              { status: { $regex: /^success(ful)?$/i } },
              { paymentStatus: { $regex: /^success(ful)?$/i } },
              { status: { $regex: /^paid$/i } },
              { paymentStatus: { $regex: /^paid$/i } },
            ],
          },
        },
        {
          $addFields: {
            saleDate: {
              $ifNull: ["$createdAt", { $ifNull: ["$updatedAt", "$_id"] }],
            },
          },
        },
        {
          $match: {
            saleDate: { $gte: monthStart },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: "%Y-%m",
                date: "$saleDate",
              },
            },
            revenue: { $sum: { $ifNull: ["$amount", 0] } },
            orders: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ])
      .toArray(),
  ]);

  const roleCounts = new Map(
    userRoleStats.map((item) => [String(item._id || "unknown"), item.count])
  );
  const totalCustomers = roleCounts.get("customer") ?? 0;
  const totalManagers =
    (roleCounts.get("manager") ?? 0) +
    (roleCounts.get("store manager") ?? 0) +
    (roleCounts.get("store_manager") ?? 0) +
    (roleCounts.get("store-manager") ?? 0);
  const totalUsers = userRoleStats.reduce((sum, item) => sum + (item.count || 0), 0);

  const orderStatusBreakdown = orderStatusAgg.map((item) => ({
    status: item._id || "unknown",
    count: item.count || 0,
  }));
  const totalOrders = orderStatusBreakdown.reduce((sum, item) => sum + item.count, 0);
  const pendingOrders = orderStatusBreakdown
    .filter((item) => item.status === "pending")
    .reduce((sum, item) => sum + item.count, 0);
  const deliveredOrders = orderStatusBreakdown
    .filter((item) => ["delivered", "out for delivery", "completed", "complete"].includes(item.status))
    .reduce((sum, item) => sum + item.count, 0);

  return {
    totalUsers,
    totalCustomers,
    totalManagers,
    totalStores,
    totalProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    totalRevenue: revenueAgg[0]?.totalRevenue ?? 0,
    monthlySales: monthlySalesAgg.map((item) => ({
      month: item._id,
      revenue: item.revenue || 0,
      orders: item.orders || 0,
    })),
    orderStatusBreakdown,
  };
};


// Get All Store Managers
export const getAllManagersService = async (): Promise<StoreManager[]> => {
  const database = db;

  // better-auth stores accounts in the "user" collection (singular);
  // match the manager role case-insensitively so no manager is missed
  const managers = await database
    .collection<StoreManager>("user")
    .find(
      { role: { $regex: /^manager$/i } } as unknown as Filter<StoreManager>,
      {
        projection: {
          password: 0,
        },
      }
    )
    .sort({ createdAt: -1 })
    .toArray();

  // Accounts created before the status flag existed are active by default
  return managers.map((manager) => ({
    ...manager,
    isActive: typeof manager.isActive === "boolean" ? manager.isActive : true,
  }));
};

// Activate / Deactivate Manager
export const updateManagerStatusService = async (
  managerId: string,
  isActive: boolean
): Promise<boolean> => {
  const database = db;

  if (!ObjectId.isValid(managerId)) {
    throw new AdminServiceError("Invalid manager ID", 400);
  }

  const result = await database.collection("user").updateOne(
    {
      _id: new ObjectId(managerId),
      // same case-insensitive manager role filter as the listing above
      role: { $regex: /^manager$/i },
    },
    {
      $set: {
        isActive,
        updatedAt: new Date(),
      },
    }
  );

  return result.matchedCount > 0;
};


//  TransactionResponse 

export const getAllTransactionsService = async (
  status?: string
): Promise<TransactionResponse[]> => {
  const database = db;

  const normalizedStatus = status?.trim();
  const matchStage = normalizedStatus
    ? {
        status: {
          $regex: `^${normalizedStatus.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
          $options: "i",
        },
      }
    : {};

  const transactions = await database
    .collection("transactions")
    .aggregate<TransactionResponse>([
      {
        $match: matchStage,
      },
      {
        $lookup: {
          from: "orders",
          localField: "orderId",
          foreignField: "_id",
          as: "order",
        },
      },
      {
        $unwind: {
          path: "$order",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "user",
          localField: "customerId",
          foreignField: "_id",
          as: "customer",
        },
      },
      {
        $unwind: {
          path: "$customer",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $project: {
          _id: 1,
          transactionId: 1,
          orderNumber: "$order.orderNumber",
          customer: {
            $cond: [
              { $ifNull: ["$customer._id", false] },
              {
                name: "$customer.name",
                email: "$customer.email",
              },
              null,
            ],
          },
          amount: 1,
          paymentStatus: "$status",
        },
      },
      {
        $sort: {
          _id: -1,
        },
      },
    ])
    .toArray();

  return transactions;
};

// profile

export const getAdminProfileService = async (adminId: string) => {
  const database = db;

  if (!ObjectId.isValid(adminId)) {
    throw new AdminServiceError("Invalid admin ID", 400);
  }

  const admin = await database.collection("user").findOne(
    {
      _id: new ObjectId(adminId),
      role: "admin",
    },
    {
      projection: {
        password: 0,
      },
    }
  );

  return admin;
};

export const updateAdminProfileService = async (
  adminId: string,
  data: AdminProfileUpdateInput
) => {
  const database = db;

  if (!ObjectId.isValid(adminId)) {
    throw new AdminServiceError("Invalid admin ID", 400);
  }

  const updateData: AdminProfileUpdateInput & {
    updatedAt: Date;
  } = {
    ...data,
    updatedAt: new Date(),
  };

  const result = await database.collection("user").findOneAndUpdate(
    {
      _id: new ObjectId(adminId),
      role: "admin",
    },
    {
      $set: updateData,
    },
    {
      returnDocument: "after",
      projection: {
        password: 0,
      },
    }
  );

  return result;
};