import { type Filter, ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { type Product, productCollection } from "../products/products.model.js";
import {
  CreateProductResult,
  ManagerOverview,
  ManagerStore,
  ManagerStoreInfo,
  ManagerUserDoc,
  ProductCreateInput,
  ProductUpdateInput,
  SalesDocument,
  StoreMutationResult,
} from "./manager.model.js";

// A product with this many units (or fewer) left is considered "low stock"
const LOW_STOCK_THRESHOLD = 10;

// Resolve a collection by trying the default name and its common aliases
const resolveCollection = (
  collectionNames: Set<string> | null,
  defaultName: string,
  aliases: string[]
) => {
  const name =
    collectionNames &&
    (aliases.find((alias) => collectionNames.has(alias)) ?? defaultName);
  return db.collection(name || defaultName);
};

const getCollectionNames = async (): Promise<Set<string> | null> => {
  try {
    const collections = await db
      .listCollections({}, { nameOnly: true })
      .toArray();
    return new Set(collections.map((item) => item.name));
  } catch {
    return null;
  }
};

export const getManagerOverviewService = async (): Promise<ManagerOverview> => {
  const collectionNames = await getCollectionNames();

  const ordersCollection = resolveCollection(collectionNames, "orders", [
    "orders",
    "Orders",
    "order",
    "Order",
  ]);
  const transactionsCollection = resolveCollection(collectionNames, "transactions", [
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
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    totalOrders,
    pendingOrders,
    completedOrders,
    salesFromTransactions,
    salesFromOrders,
  ] = await Promise.all([
    // Total Products
    productCollection.countDocuments(),

    // Available Products
    productCollection.countDocuments({ isAvailable: true }),

    // Low Stock Products (in stock, but running out)
    productCollection.countDocuments({
      stock: { $gt: 0, $lte: LOW_STOCK_THRESHOLD },
    }),

    // Out of Stock Products
    productCollection.countDocuments({ stock: { $lte: 0 } }),

    // Total Orders
    ordersCollection.countDocuments(),

    // Pending Orders
    ordersCollection.countDocuments({ status: /^pending$/i }),

    // Completed Orders
    ordersCollection.countDocuments({
      status: /^(completed|delivered)$/i,
    }),

    // Total Sales from successful payments
    transactionsCollection
      .aggregate<SalesDocument>([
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
            total: { $sum: "$amount" },
          },
        },
      ])
      .toArray(),

    // Fallback: sales from completed orders when no transaction records exist
    ordersCollection
      .aggregate<SalesDocument>([
        {
          $match: { status: /^(completed|delivered)$/i },
        },
        {
          $group: {
            _id: null,
            total: {
              $sum: {
                $ifNull: [
                  "$totalAmount",
                  { $ifNull: ["$total", { $ifNull: ["$amount", 0] }] },
                ],
              },
            },
          },
        },
      ])
      .toArray(),
  ]);

  const transactionSales = salesFromTransactions[0]?.total ?? 0;
  const orderSales = salesFromOrders[0]?.total ?? 0;

  return {
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    totalOrders,
    pendingOrders,
    completedOrders,
    totalSales: transactionSales > 0 ? transactionSales : orderSales,
  };
};

// ---------------------------------------------------------------------------
// My Store: products belonging to the logged-in manager's assigned store
// ---------------------------------------------------------------------------

const toStoreKey = (value: unknown): string | undefined => {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (value && typeof value === "object" && "toString" in value) {
    const text = String(value);
    return text && text !== "[object Object]" ? text : undefined;
  }
  return undefined;
};

// Locate the manager's user document (better-auth uses "user", some data uses "users")
const findManagerUser = async (
  managerId: string
): Promise<ManagerUserDoc | null> => {
  if (!ObjectId.isValid(managerId)) return null;

  const _id = new ObjectId(managerId);

  for (const name of ["user", "users"]) {
    const doc = await db
      .collection<ManagerUserDoc>(name)
      .findOne({ _id } as Filter<ManagerUserDoc>);
    if (doc) return doc;
  }

  return null;
};

// Resolve the store assigned to the authenticated manager.
// The assignment lives on the manager's own user document (`storeId`,
// assigned by the admin) - it is never hardcoded and never taken from
// the request.
export const resolveManagerStore = async (
  managerId: string
): Promise<ManagerStore | null> => {
  const manager = await findManagerUser(managerId);
  if (!manager) return null;

  const storeId = toStoreKey(manager.storeId);
  const storeName = toStoreKey(manager.storeName);

  if (!storeId && !storeName) return null;

  return {
    ...(storeId ? { storeId } : {}),
    ...(storeName ? { storeName } : {}),
  };
};

// The name products of this store are identified by. Falls back to the
// assigned store id, which may itself hold the store name.
const effectiveStoreName = (store: ManagerStore): string | undefined =>
  store.storeName ?? store.storeId;

// GET /manager/store - store assigned to the signed-in manager
export const getManagerStoreInfoService = async (
  managerId: string
): Promise<ManagerStoreInfo> => {
  const store = await resolveManagerStore(managerId);
  const storeName = store ? effectiveStoreName(store) : undefined;

  return {
    assigned: Boolean(store && (store.storeId || store.storeName)),
    ...(store?.storeId ? { storeId: store.storeId } : {}),
    ...(storeName ? { storeName } : {}),
  };
};

// Build a Mongo filter that only matches products of the given store
const buildStoreFilter = (store: ManagerStore): Filter<Product> | null => {
  const clauses: Filter<Product>[] = [];

  if (store.storeId) {
    // The assigned store id may be stored as a string or as an ObjectId
    clauses.push({ storeId: store.storeId } as Filter<Product>);
    if (ObjectId.isValid(store.storeId)) {
      clauses.push({ storeId: new ObjectId(store.storeId) } as Filter<Product>);
    }
    // Products identify their store with `storeName`, so an assigned id
    // that equals the store name must match those products too
    clauses.push({ storeName: store.storeId });
  }

  if (store.storeName) {
    clauses.push({ storeName: store.storeName });
  }

  if (clauses.length === 0) return null;
  if (clauses.length === 1) return clauses[0];

  return { $or: clauses };
};

// GET /manager/products - all products of the manager's assigned store
export const getMyStoreProductsService = async (
  managerId: string
): Promise<Product[]> => {
  const store = await resolveManagerStore(managerId);
  if (!store) return [];

  const filter = buildStoreFilter(store);
  if (!filter) return [];

  return await productCollection.find(filter).toArray();
};

// PATCH /manager/products/:id - update a product owned by the manager's store
export const updateMyStoreProductService = async (
  managerId: string,
  productId: string,
  updates: ProductUpdateInput
): Promise<StoreMutationResult> => {
  const store = await resolveManagerStore(managerId);
  if (!store) return { status: "forbidden" };

  if (!ObjectId.isValid(productId)) return { status: "not_found" };

  const storeFilter = buildStoreFilter(store);
  if (!storeFilter) return { status: "forbidden" };

  const filter: Filter<Product> = {
    _id: new ObjectId(productId),
    ...storeFilter,
  };

  const product = await productCollection.findOneAndUpdate(
    filter,
    { $set: { ...updates, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!product) return { status: "not_found" };

  return { status: "ok", product };
};

// DELETE /manager/products/:id - delete a product owned by the manager's store
export const deleteMyStoreProductService = async (
  managerId: string,
  productId: string
): Promise<StoreMutationResult> => {
  const store = await resolveManagerStore(managerId);
  if (!store) return { status: "forbidden" };

  if (!ObjectId.isValid(productId)) return { status: "not_found" };

  const storeFilter = buildStoreFilter(store);
  if (!storeFilter) return { status: "forbidden" };

  const result = await productCollection.deleteOne({
    _id: new ObjectId(productId),
    ...storeFilter,
  } as Filter<Product>);

  if (result.deletedCount === 0) return { status: "not_found" };

  return { status: "ok" };
};

// POST /manager/products - create a product in the manager's assigned store
export const createMyStoreProductService = async (
  managerId: string,
  input: ProductCreateInput
): Promise<CreateProductResult> => {
  const store = await resolveManagerStore(managerId);
  if (!store) return { status: "forbidden" };

  const assignedName = effectiveStoreName(store);
  if (!assignedName) return { status: "forbidden" };

  // The store identity always comes from the manager's own assignment - a
  // supplied store name must match it so a product can never land in a
  // foreign store
  if (input.storeName && input.storeName.trim() !== assignedName) {
    return { status: "store_mismatch" };
  }

  const price = input.price;
  const discountPrice = input.discountPrice ?? price;
  const discountPercentage =
    price > 0
      ? Math.max(0, Math.round(((price - discountPrice) / price) * 100))
      : 0;

  const now = new Date();
  const product: Product = {
    name: input.name,
    description: input.description,
    image: input.image,
    storeName: assignedName,
    category: input.category,
    unit: input.unit,
    price,
    discountPrice,
    discountPercentage,
    isAvailable: true,
    isFeatured: false,
    isActive: true,
    stock: input.stock,
    createdAt: now,
    updatedAt: now,
  };

  const result = await productCollection.insertOne(product);

  return { status: "ok", product: { ...product, _id: result.insertedId } };
};
