
// import { db } from "../../config/db.js";
import { db } from "../../config/db.js";
import { AdminStats, RevenueDocument } from "./admin.model.js";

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
