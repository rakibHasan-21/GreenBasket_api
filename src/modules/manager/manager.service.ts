import { Document, ObjectId } from "mongodb";
import { db } from "../../config/db.js";
import {
  ManagerOverviewStats,
  ManagerUser,
  StoreDocument,
} from "./manager.model.js";

const LOW_STOCK_THRESHOLD = 10;

interface ManagerStoreContext {
  storeIds: Array<ObjectId | string>;
  storeName?: string;
}

interface ServiceHints {
  storeId?: ObjectId | string;
  storeName?: string;
}

const isObjectIdString = (value: string) => /^[a-f\d]{24}$/i.test(value);

const buildIdVariants = (value: ObjectId | string) => {
  const variants: Array<ObjectId | string> = [value];

  if (typeof value === "string" && isObjectIdString(value)) {
    variants.push(new ObjectId(value));
  } else if (value instanceof ObjectId) {
    variants.push(value.toHexString());
  }

  return variants;
};

const addIdVariants = (
  target: Array<ObjectId | string>,
  value: unknown
) => {
  if (typeof value === "string" && value.trim()) {
    for (const variant of buildIdVariants(value.trim())) {
      if (!target.some((existing) => String(existing) === String(variant))) {
        target.push(variant);
      }
    }
  } else if (value instanceof ObjectId) {
    for (const variant of buildIdVariants(value)) {
      if (!target.some((existing) => String(existing) === String(variant))) {
        target.push(variant);
      }
    }
  }
};

const pickString = (...values: unknown[]) => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }

  return undefined;
};

const getCollection = (
  collectionNames: Set<string> | null,
  defaultName: string,
  aliases: string[]
) => {
  const name =
    collectionNames &&
    (aliases.find((alias) => collectionNames.has(alias)) ?? defaultName);

  return db.collection<Document>(name || defaultName);
};

const resolveManagerStore = async (
  managerId: string,
  hints: ServiceHints,
  collectionNames: Set<string> | null
): Promise<ManagerStoreContext | null> => {
  const managerIdVariants = buildIdVariants(managerId);
  const managerFilter = {
    $or: managerIdVariants.map((id) => ({ _id: id })),
    role: /^(manager|store[\s_-]?manager)$/i,
  } as any;

  const [primaryManager, fallbackManager] = await Promise.all([
    db.collection<Document>("user").findOne<ManagerUser>(managerFilter),
    db.collection<Document>("users").findOne<ManagerUser>(managerFilter),
  ]);

  const manager = primaryManager ?? fallbackManager;

  const storeIds: Array<ObjectId | string> = [];
  let storeName: string | undefined;

  if (manager) {
    const managerObject =
      manager.store &&
      typeof manager.store === "object" &&
      !(manager.store instanceof ObjectId)
        ? manager.store
        : undefined;
    const assignedObject =
      manager.assignedStore &&
      typeof manager.assignedStore === "object" &&
      !(manager.assignedStore instanceof ObjectId)
        ? manager.assignedStore
        : undefined;

    addIdVariants(storeIds, manager.storeId);
    addIdVariants(storeIds, manager.store_id);
    addIdVariants(storeIds, manager.assignedStoreId);
    addIdVariants(storeIds, managerObject?._id);
    addIdVariants(storeIds, managerObject?.storeId);
    addIdVariants(storeIds, assignedObject?._id);
    addIdVariants(storeIds, assignedObject?.storeId);

    const storeFieldId =
      manager.store instanceof ObjectId
        ? manager.store
        : typeof manager.store === "string" && isObjectIdString(manager.store)
          ? manager.store
          : undefined;
    const assignedStoreFieldId =
      manager.assignedStore instanceof ObjectId
        ? manager.assignedStore
        : typeof manager.assignedStore === "string" &&
            isObjectIdString(manager.assignedStore)
          ? manager.assignedStore
          : undefined;

    addIdVariants(storeIds, storeFieldId);
    addIdVariants(storeIds, assignedStoreFieldId);

    storeName = pickString(
      manager.storeName,
      manager.store_name,
      manager.assignedStoreName,
      typeof manager.store === "string" && !isObjectIdString(manager.store)
        ? manager.store
        : undefined,
      typeof manager.assignedStore === "string" &&
        !isObjectIdString(manager.assignedStore)
        ? manager.assignedStore
        : undefined,
      managerObject?.name,
      managerObject?.storeName,
      assignedObject?.name,
      assignedObject?.storeName
    );
  } else {
    // Allows the service to be called directly with a storeId.
    addIdVariants(storeIds, managerId);
  }

  if (hints.storeId !== undefined) {
    addIdVariants(storeIds, hints.storeId);
  }

  if (hints.storeName) {
    storeName = hints.storeName.trim() || storeName;
  }

  const storesCollection = getCollection(collectionNames, "stores", [
    "stores",
    "Stores",
    "store",
    "Store",
  ]);

  const storeLookupConditions: Record<string, unknown>[] = [];

  if (storeIds.length) {
    storeLookupConditions.push({ _id: { $in: storeIds } });
    storeLookupConditions.push({ storeId: { $in: storeIds } });
  }

  const managerStoreConditions = managerIdVariants.flatMap((id) => [
    { managerId: id },
    { manager: id },
    { userId: id },
  ]);

  const [storesById, storesByManager] = await Promise.all([
    storeLookupConditions.length
      ? storesCollection
          .find<StoreDocument>({ $or: storeLookupConditions } as any)
          .toArray()
      : Promise.resolve([]),
    storesCollection
      .find<StoreDocument>({ $or: managerStoreConditions } as any)
      .toArray(),
  ]);

  const storeDocuments = [...storesById, ...storesByManager];

  for (const store of storeDocuments) {
    if (!storeName) {
      storeName = pickString(store.name, store.storeName, store.title);
    }

    addIdVariants(storeIds, store._id);
    addIdVariants(storeIds, store.storeId);
  }

  if (storeIds.length === 0 && !storeName) {
    return null;
  }

  return {
    storeIds,
    ...(storeName ? { storeName } : {}),
  };
};

export const getManagerOverviewService = async (
  managerId: string,
  hints: ServiceHints = {}
): Promise<ManagerOverviewStats | null> => {
  if (!managerId && hints.storeId === undefined) {
    return null;
  }

  let collectionNames: Set<string> | null = null;
  try {
    const collections = await db
      .listCollections({}, { nameOnly: true })
      .toArray();
    collectionNames = new Set(collections.map((item) => item.name));
  } catch {
    collectionNames = null;
  }

  const store = await resolveManagerStore(
    managerId,
    hints,
    collectionNames
  );

  if (!store) {
    return null;
  }

  const productsCollection = getCollection(collectionNames, "Product", [
    "Product",
    "products",
    "Products",
    "product",
  ]);
  const ordersCollection = getCollection(collectionNames, "orders", [
    "orders",
    "Orders",
    "order",
    "Order",
  ]);
  const transactionsCollection = getCollection(collectionNames, "transactions", [
    "transactions",
    "Transactions",
    "transaction",
    "Transaction",
    "payments",
    "Payments",
  ]);

  const { storeIds, storeName } = store;

  const productScopeConditions: Record<string, unknown>[] = [];
  if (storeIds.length) {
    productScopeConditions.push({ storeId: { $in: storeIds } });
    productScopeConditions.push({ store_id: { $in: storeIds } });
    productScopeConditions.push({ store: { $in: storeIds } });
  }
  if (storeName) {
    productScopeConditions.push({ storeName });
    productScopeConditions.push({ store_name: storeName });
    productScopeConditions.push({ store: storeName });
  }

  const productScope = { $or: productScopeConditions };

  const storeProducts = await productsCollection
    .find<{ _id?: ObjectId | string }>(productScope as any, {
      projection: { _id: 1 },
    })
    .toArray();

  const productIdVariants: Array<ObjectId | string> = [];
  for (const product of storeProducts) {
    addIdVariants(productIdVariants, product._id);
  }

  const withProductScope = (extra: Record<string, unknown>) => ({
    $and: [productScope, extra],
  });

  const [
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
  ] = await Promise.all([
    productsCollection.countDocuments(productScope as any),

    productsCollection.countDocuments(
      withProductScope({
        isAvailable: true,
        isActive: { $ne: false },
      }) as any
    ),

    productsCollection.countDocuments(
      withProductScope({
        stock: { $gt: 0, $lte: LOW_STOCK_THRESHOLD },
      }) as any
    ),

    productsCollection.countDocuments(
      withProductScope({
        stock: { $lte: 0 },
      }) as any
    ),
  ]);

  const orderScopeConditions: Record<string, unknown>[] = [];
  if (storeIds.length) {
    orderScopeConditions.push({ storeId: { $in: storeIds } });
    orderScopeConditions.push({ store_id: { $in: storeIds } });
    orderScopeConditions.push({ store: { $in: storeIds } });
    orderScopeConditions.push({ "items.storeId": { $in: storeIds } });
    orderScopeConditions.push({ "items.store_id": { $in: storeIds } });
  }
  if (storeName) {
    orderScopeConditions.push({ storeName });
    orderScopeConditions.push({ store_name: storeName });
    orderScopeConditions.push({ store: storeName });
    orderScopeConditions.push({ "items.storeName": storeName });
  }
  if (productIdVariants.length) {
    orderScopeConditions.push({ "items.productId": { $in: productIdVariants } });
    orderScopeConditions.push({ "items.product": { $in: productIdVariants } });
  }

  const orderScope = { $or: orderScopeConditions };

  const pendingFilter = {
    $or: [
      { status: /^pending$/i },
      { orderStatus: /^pending$/i },
    ],
  };

  const completedFilter = {
    $or: [
      { status: /^(completed|delivered)$/i },
      { orderStatus: /^(completed|delivered)$/i },
    ],
  };

  const orderScopeFilter = (extra: Record<string, unknown>) => ({
    $and: [orderScope, extra],
  });

  const [totalOrders, pendingOrders, completedOrders, storeOrders] =
    await Promise.all([
      ordersCollection.countDocuments(orderScope as any),
      ordersCollection.countDocuments(orderScopeFilter(pendingFilter) as any),
      ordersCollection.countDocuments(orderScopeFilter(completedFilter) as any),
      ordersCollection
        .find<{ _id?: ObjectId | string }>(orderScope as any, {
          projection: { _id: 1 },
        })
        .toArray(),
    ]);

  const orderIdVariants: Array<ObjectId | string> = [];
  for (const order of storeOrders) {
    addIdVariants(orderIdVariants, order._id);
  }

  const transactionScopeConditions: Record<string, unknown>[] = [];
  if (storeIds.length) {
    transactionScopeConditions.push({ storeId: { $in: storeIds } });
    transactionScopeConditions.push({ store_id: { $in: storeIds } });
    transactionScopeConditions.push({ store: { $in: storeIds } });
  }
  if (storeName) {
    transactionScopeConditions.push({ storeName });
    transactionScopeConditions.push({ store_name: storeName });
    transactionScopeConditions.push({ store: storeName });
  }
  if (orderIdVariants.length) {
    transactionScopeConditions.push({ orderId: { $in: orderIdVariants } });
    transactionScopeConditions.push({ order: { $in: orderIdVariants } });
  }

  const transactionScope = { $or: transactionScopeConditions };

  const successfulPaymentFilter = {
    $or: [
      { status: /^success(ful)?$/i },
      { paymentStatus: /^success(ful)?$/i },
      { status: /^(paid|completed)$/i },
      { paymentStatus: /^(paid|completed)$/i },
    ],
  };

  const transactionAmountExpression = {
    $ifNull: [
      "$amount",
      {
        $ifNull: [
          "$totalAmount",
          { $ifNull: ["$paidAmount", { $ifNull: ["$total", 0] }] },
        ],
      },
    ],
  };

  const salesResult =
    transactionScopeConditions.length > 0
      ? await transactionsCollection
          .aggregate<{ _id: null; totalSales: number }>([
            {
              $match: {
                $and: [transactionScope, successfulPaymentFilter],
              } as any,
            },
            {
              $group: {
                _id: null,
                totalSales: {
                  $sum: transactionAmountExpression,
                },
              },
            },
          ])
          .toArray()
      : [];

  const totalSales = Number(salesResult[0]?.totalSales ?? 0);

  return {
    totalProducts,
    availableProducts,
    lowStockProducts,
    outOfStockProducts,
    totalOrders,
    pendingOrders,
    completedOrders,
    totalSales,
  };
};

export default {
  getManagerOverviewService,
};
