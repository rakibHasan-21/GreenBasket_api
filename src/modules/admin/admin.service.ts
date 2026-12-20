
import { ObjectId, type Filter } from "mongodb";
import { db } from "../../config/db.js";
import { AdminProfileUpdateInput, AdminStats, RevenueDocument, StoreManager, TransactionResponse } from "./admin.model.js";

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
    throw new Error("Invalid manager ID");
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

  const matchStage = status
    ? { status }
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
          from: "users",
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
    throw new Error("Invalid admin ID");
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
    throw new Error("Invalid admin ID");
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