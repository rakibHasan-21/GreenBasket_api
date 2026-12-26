import { type Filter, ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import { type Product, productCollection } from "../products/products.model.js";
import {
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

// Product stats are scoped to the signed-in manager's store (assigned
// store id / store name, plus products they added themselves) so a new
// product immediately shows up in the Overview numbers. Falls back to the
// unscoped counts when no manager id is available.
export const getManagerOverviewService = async (
  managerId?: string
): Promise<ManagerOverview> => {
  const collectionNames = await getCollectionNames();

  const ordersCollection = resolveCollection(collectionNames, "orders", [
    "orders",
    "Orders",
    "order",
    "Order",
  ]);

  const store = managerId ? await resolveManagerStore(managerId) : null;
  const storeName = store ? effectiveStoreName(store) : undefined;
  const storeId = store?.storeId;

  const productFilter = managerId ? await buildMyStoreFilter(managerId) : null;
  const productScope: Filter<Product> = productFilter ?? {};

  const orderClauses: Record<string, unknown>[] = [];
  const storeNames = new Set<string>();

  const addStoreName = (value: unknown) => {
    const key = toStoreKey(value);
    if (key) storeNames.add(key);
  };

  addStoreName(storeName);
  addStoreName(storeId);

  if (managerId && ObjectId.isValid(managerId)) {
    const managerProducts = await productCollection
      .find(
        { managerId } as Filter<Product>,
        { projection: { storeName: 1, storeId: 1 } }
      )
      .toArray();

    for (const product of managerProducts) {
      addStoreName(product.storeName);
      addStoreName((product as unknown as { storeId?: unknown }).storeId);
    }
  }

  for (const name of storeNames) {
    orderClauses.push({ storeName: name });
    orderClauses.push({ "items.storeName": name });
  }

  if (storeId) {
    orderClauses.push({ storeId });
    if (ObjectId.isValid(storeId)) {
      orderClauses.push({ storeId: new ObjectId(storeId) });
    }
  }

  // If a manager has no store assignment and no store-linked products,
  // never fall back to all orders.
  const orderScope =
    orderClauses.length > 0
      ? { $or: orderClauses }
      : managerId
        ? { _id: { $exists: false } }
        : {};
  const normalizedStatusExpr = {
    $toLower: { $ifNull: ["$orderStatus", { $ifNull: ["$status", ""] }] },
  };

  const [
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    orderStatsAgg,
    bestSellingAgg,
  ] = await Promise.all([
    productCollection.countDocuments(productScope),
    productCollection.countDocuments({
      ...productScope,
      isAvailable: true,
    }),
    productCollection.countDocuments({
      ...productScope,
      stock: { $gt: 0, $lte: LOW_STOCK_THRESHOLD },
    }),
    productCollection.countDocuments({
      ...productScope,
      stock: { $lte: 0 },
    }),

    ordersCollection
      .aggregate<{
        _id: null;
        totalOrders: number;
        pendingOrders: number;
        completedOrders: number;
        totalSales: number;
      }>([
        { $match: orderScope },
        {
          $addFields: {
            normalizedStatus: normalizedStatusExpr,
          },
        },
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
                      ["completed", "complete", "delivered", "out for delivery"],
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            totalSales: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $not: [{ $in: ["$normalizedStatus", ["cancel", "cancelled", "canceled"]] }] },
                      {
                        $in: [
                          { $toLower: { $ifNull: ["$paymentStatus", ""] } },
                          ["paid", "success", "successful"],
                        ],
                      },
                    ],
                  },
                  { $ifNull: ["$totalAmount", { $ifNull: ["$total", { $ifNull: ["$amount", 0] }] }] },
                  0,
                ],
              },
            },
          },
        },
      ])
      .toArray(),

    ordersCollection
      .aggregate<{
        _id: string;
        name: string;
        totalQuantity: number;
        totalRevenue: number;
      }>([
        { $match: orderScope },
        {
          $addFields: {
            normalizedStatus: normalizedStatusExpr,
          },
        },
        {
          $match: {
            normalizedStatus: { $nin: ["cancel", "cancelled", "canceled"] },
          },
        },
        { $unwind: "$items" },
        ...(storeNames.size > 0
          ? [{ $match: { "items.storeName": { $in: Array.from(storeNames) } } }]
          : managerId
            ? [{ $match: { _id: { $exists: false } } }]
            : []),
        {
          $group: {
            _id: {
              $ifNull: ["$items.productId", { $ifNull: ["$items.name", "unknown"] }],
            },
            name: { $first: { $ifNull: ["$items.name", "Unknown Product"] } },
            totalQuantity: { $sum: { $ifNull: ["$items.quantity", 0] } },
            totalRevenue: {
              $sum: {
                $ifNull: [
                  "$items.lineTotal",
                  {
                    $multiply: [
                      { $ifNull: ["$items.price", 0] },
                      { $ifNull: ["$items.quantity", 0] },
                    ],
                  },
                ],
              },
            },
          },
        },
        { $sort: { totalQuantity: -1, totalRevenue: -1 } },
        { $limit: 5 },
      ])
      .toArray(),
  ]);

  const orderStats = orderStatsAgg[0];

  return {
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    totalOrders: orderStats?.totalOrders ?? 0,
    pendingOrders: orderStats?.pendingOrders ?? 0,
    completedOrders: orderStats?.completedOrders ?? 0,
    totalSales: orderStats?.totalSales ?? 0,
    bestSellingProducts: bestSellingAgg.map((item) => ({
      productId: String(item._id ?? ""),
      name: item.name || "Unknown Product",
      totalQuantity: item.totalQuantity || 0,
      totalRevenue: item.totalRevenue || 0,
    })),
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

// Everything that belongs in the signed-in manager's My Store page:
// products of the assigned store (matched by store id or store name) plus
// products this manager added themselves. The creator clause guarantees a
// newly added product always appears - even when the manager has no store
// assigned or typed a store name different from the assignment.
const buildMyStoreFilter = async (
  managerId: string
): Promise<Filter<Product> | null> => {
  const clauses: Filter<Product>[] = [];

  const store = await resolveManagerStore(managerId);
  const storeFilter = store ? buildStoreFilter(store) : null;
  if (storeFilter) clauses.push(storeFilter);

  if (ObjectId.isValid(managerId)) {
    clauses.push({ managerId } as Filter<Product>);
  }

  if (clauses.length === 0) return null;
  if (clauses.length === 1) return clauses[0];

  return { $or: clauses };
};

// GET /manager/products - products of the manager's assigned store plus
// products they added themselves
export const getMyStoreProductsService = async (
  managerId: string
): Promise<Product[]> => {
  const filter = await buildMyStoreFilter(managerId);
  if (!filter) return [];

  return await productCollection.find(filter).toArray();
};

// PATCH /manager/products/:id - update a product visible in the manager's store
export const updateMyStoreProductService = async (
  managerId: string,
  productId: string,
  updates: ProductUpdateInput
): Promise<StoreMutationResult> => {
  if (!ObjectId.isValid(productId)) return { status: "not_found" };

  const storeFilter = await buildMyStoreFilter(managerId);
  if (!storeFilter) return { status: "forbidden" };

  const filter: Filter<Product> = {
    _id: new ObjectId(productId),
    ...storeFilter,
  };

  const existing = await productCollection.findOne(filter);
  if (!existing) return { status: "not_found" };

  const nextPrice = updates.price ?? existing.price;
  const hasDiscountPrice = Object.prototype.hasOwnProperty.call(updates, "discountPrice");
  let nextDiscountPrice = hasDiscountPrice
    ? (updates.discountPrice ?? nextPrice)
    : (existing.discountPrice ?? nextPrice);

  if (nextDiscountPrice > nextPrice) {
    // If price was lowered below an existing discount, clamp to price (no discount).
    if (!hasDiscountPrice && Object.prototype.hasOwnProperty.call(updates, "price")) {
      nextDiscountPrice = nextPrice;
    } else {
      return { status: "invalid", message: "Discount price cannot be greater than price" };
    }
  }

  const discountPercentage =
    nextPrice > 0 && nextDiscountPrice > 0 && nextDiscountPrice < nextPrice
      ? Math.max(0, Math.round(((nextPrice - nextDiscountPrice) / nextPrice) * 100))
      : 0;

  const normalizedUpdates: ProductUpdateInput = {
    ...updates,
    ...(Object.prototype.hasOwnProperty.call(updates, "price") ||
    Object.prototype.hasOwnProperty.call(updates, "discountPrice")
      ? {
          price: nextPrice,
          discountPrice: nextDiscountPrice,
          discountPercentage,
        }
      : {}),
  };

  const product = await productCollection.findOneAndUpdate(
    filter,
    { $set: { ...normalizedUpdates, updatedAt: new Date() } },
    { returnDocument: "after" }
  );

  if (!product) return { status: "not_found" };

  return { status: "ok", product };
};

// DELETE /manager/products/:id - delete a product visible in the manager's store
export const deleteMyStoreProductService = async (
  managerId: string,
  productId: string
): Promise<StoreMutationResult> => {
  if (!ObjectId.isValid(productId)) return { status: "not_found" };

  const storeFilter = await buildMyStoreFilter(managerId);
  if (!storeFilter) return { status: "forbidden" };

  const result = await productCollection.deleteOne({
    _id: new ObjectId(productId),
    ...storeFilter,
  } as Filter<Product>);

  if (result.deletedCount === 0) return { status: "not_found" };

  return { status: "ok" };
};

// POST /manager/products - create a product. The manager types the store
// name themselves and it is saved with the product as provided, so no
// assigned store is required (authentication still happens in middleware).
// The creator's id is stamped on the document so the product shows up in
// their My Store page and Overview statistics right away.
export const createMyStoreProductService = async (
  managerId: string,
  input: ProductCreateInput
): Promise<Product> => {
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
    storeName: input.storeName,
    ...(ObjectId.isValid(managerId) ? { managerId } : {}),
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

  return { ...product, _id: result.insertedId };
};
