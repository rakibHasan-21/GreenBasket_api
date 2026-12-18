
import { ObjectId } from "mongodb";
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

  const [
    totalCustomers,
    totalManagers,
    totalStores,
    totalProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    revenueResult,
  ] = await Promise.all([
    // Total Customers
    usersCollection.countDocuments({
      role: /^customer$/i,
    }),

    // Total Store Managers
    usersCollection.countDocuments({
      role: /^(manager|store[\s_-]?manager)$/i,
    }),

    // Total Stores
    storesCollection.countDocuments(),

    // Total Products
    productsCollection.countDocuments(),

    // Total Orders
    ordersCollection.countDocuments(),

    // Pending Orders
    ordersCollection.countDocuments({
      status: /^pending$/i,
    }),

    // Delivered Orders
    ordersCollection.countDocuments({
      status: /^delivered$/i,
    }),

    // Total Revenue from Successful Payments
    transactionsCollection
      .aggregate<RevenueDocument>([
        {
          $match: {
            $or: [
              { status: /^success(ful)?$/i },
              { paymentStatus: /^success(ful)?$/i },
            ],
          },
        },
        {
          $group: {
            _id: null,
            totalRevenue: {
              $sum: "$amount",
            },
          },
        },
      ])
      .toArray(),
  ]);

  const totalRevenue = revenueResult[0]?.totalRevenue ?? 0;

  return {
    totalCustomers,
    totalManagers,
    totalStores,
    totalProducts,
    totalOrders,
    pendingOrders,
    deliveredOrders,
    totalRevenue,
  };
};


// Get All Store Managers
export const getAllManagersService = async (): Promise<StoreManager[]> => {
  const database = db;

  const managers = await database
    .collection<StoreManager>("users")
    .find(
      { role: "manager" },
      {
        projection: {
          password: 0,
        },
      }
    )
    .sort({ createdAt: -1 })
    .toArray();

  return managers;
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

  const result = await database.collection("users").updateOne(
    {
      _id: new ObjectId(managerId),
      role: "manager",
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

  const admin = await database.collection("users").findOne(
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

  const result = await database.collection("users").findOneAndUpdate(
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