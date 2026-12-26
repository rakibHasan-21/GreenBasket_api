import { ObjectId, type Filter, type Sort } from "mongodb";
import { Product, productCollection } from "./products.model.js";

export interface ProductQueryOptions {
  search?: string;
  category?: string;
  store?: string;
  availability?: "all" | "in-stock" | "out-of-stock";
  minPrice?: number;
  maxPrice?: number;
  sort?: "newest" | "price-low" | "price-high";
  page?: number;
  limit?: number;
}

export interface PaginatedProductsResult {
  products: Product[];
  pagination: {
    page: number;
    limit: number;
    totalProducts: number;
    totalPages: number;
    hasPrevPage: boolean;
    hasNextPage: boolean;
  };
  filters: {
    categories: string[];
    stores: string[];
  };
}

const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getEffectivePriceExpression = () => ({
  $cond: [
    {
      $and: [
        { $gt: ["$discountPrice", 0] },
        { $lt: ["$discountPrice", "$price"] },
      ],
    },
    "$discountPrice",
    "$price",
  ],
});

// All products for Shop Page (supports filters + pagination)
const loadAllProducts = async (
  options: ProductQueryOptions = {}
): Promise<PaginatedProductsResult> => {
  const page = Number.isFinite(options.page) && (options.page ?? 0) > 0
    ? Math.floor(options.page as number)
    : 1;
  const limitRaw = Number.isFinite(options.limit) && (options.limit ?? 0) > 0
    ? Math.floor(options.limit as number)
    : 12;
  const limit = Math.min(Math.max(limitRaw, 1), 24);
  const skip = (page - 1) * limit;

  const filter: Filter<Product> = { isActive: true };

  const availability = options.availability ?? "in-stock";
  if (availability === "in-stock") {
    filter.isAvailable = true;
    filter.stock = { $gt: 0 } as unknown as number;
  } else if (availability === "out-of-stock") {
    filter.$or = [{ isAvailable: false }, { stock: { $lte: 0 } as unknown as number }];
  }

  if (options.category && options.category !== "All") {
    filter.category = options.category;
  }

  if (options.store && options.store !== "All") {
    filter.storeName = options.store;
  }

  if (options.search?.trim()) {
    const regex = new RegExp(escapeRegExp(options.search.trim()), "i");
    const searchOr: Filter<Product>[] = [
      { name: { $regex: regex } } as Filter<Product>,
      { description: { $regex: regex } } as Filter<Product>,
      { category: { $regex: regex } } as Filter<Product>,
      { storeName: { $regex: regex } } as Filter<Product>,
      { unit: { $regex: regex } } as Filter<Product>,
    ];
    filter.$and = [...(filter.$and ?? []), { $or: searchOr } as Filter<Product>];
  }

  const minPrice = typeof options.minPrice === "number" && Number.isFinite(options.minPrice)
    ? options.minPrice
    : undefined;
  const maxPrice = typeof options.maxPrice === "number" && Number.isFinite(options.maxPrice)
    ? options.maxPrice
    : undefined;

  const sort: Sort =
    options.sort === "price-low"
      ? { effectivePrice: 1, createdAt: -1, _id: -1 }
      : options.sort === "price-high"
        ? { effectivePrice: -1, createdAt: -1, _id: -1 }
        : { createdAt: -1, _id: -1 };

  const pipeline: Record<string, unknown>[] = [
    { $match: filter },
    { $addFields: { effectivePrice: getEffectivePriceExpression() } },
  ];

  if (minPrice !== undefined || maxPrice !== undefined) {
    const priceMatch: Record<string, number> = {};
    if (minPrice !== undefined) priceMatch.$gte = minPrice;
    if (maxPrice !== undefined) priceMatch.$lte = maxPrice;
    pipeline.push({ $match: { effectivePrice: priceMatch } });
  }

  pipeline.push({
    $facet: {
      items: [
        { $sort: sort as Record<string, 1 | -1> },
        { $skip: skip },
        { $limit: limit },
      ],
      total: [{ $count: "count" }],
    },
  });

  const [result, categoryRows, storeRows] = await Promise.all([
    productCollection
      .aggregate<{
        items: Product[];
        total: { count: number }[];
      }>(pipeline as any)
      .toArray()
      .then((rows) => rows[0]),
    productCollection.distinct("category", { isActive: true } as Filter<Product>),
    productCollection.distinct("storeName", { isActive: true } as Filter<Product>),
  ]);

  const totalProducts = result?.total?.[0]?.count ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalProducts / limit));
  const safePage = Math.min(page, totalPages);

  // If requested page is out of range and there are results, refetch last valid page.
  if (safePage !== page && totalProducts > 0) {
    return loadAllProducts({ ...options, page: safePage, limit });
  }

  return {
    products: (result?.items ?? []).map((item) => {
      const { effectivePrice: _effectivePrice, ...rest } = item as Product & {
        effectivePrice?: number;
      };
      return rest as Product;
    }),
    pagination: {
      page,
      limit,
      totalProducts,
      totalPages,
      hasPrevPage: page > 1,
      hasNextPage: page < totalPages,
    },
    filters: {
      categories: (categoryRows ?? [])
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .sort((a, b) => a.localeCompare(b)),
      stores: (storeRows ?? [])
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0)
        .sort((a, b) => a.localeCompare(b)),
    },
  };
};

// Featured products
const loadFeaturedProducts = (): Promise<Product[]> => {
  return productCollection.find({
    isAvailable: true,
    isActive: true,
  }).toArray();
};

// Single product details
const loadProductById = async (id: string) => {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  return productCollection.findOne({
    _id: new ObjectId(id),
    isAvailable: true,
    isActive: true,
  });
};

const loadAllOffers = () => {
  return productCollection
    .find({
      isAvailable: true,
      isActive: true,
      $expr: {
        $and: [
          { $gt: ["$discountPrice", 0] },
          { $lt: ["$discountPrice", "$price"] },
        ],
      },
    } as Filter<Product>)
    .toArray();
};

export default {
  loadAllProducts,
  loadFeaturedProducts,
  loadProductById,
  loadAllOffers,
};