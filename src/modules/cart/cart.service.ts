import { ObjectId, type Filter } from "mongodb";
import {
  CartCollection,
  type AddToCartInput,
  type Cart,
  type CartProductItem,
  type CartSummary,
  type UpdateCartInput,
} from "./cart.model.js";
import {
  productCollection,
  type Product,
} from "../products/products.model.js";

const isObjectIdString = (value: string): boolean =>
  /^[a-f\d]{24}$/i.test(value);

const roundCurrency = (value: number): number =>
  Math.round((value + Number.EPSILON) * 100) / 100;

const parseQuantity = (value: unknown, fallback?: number): number => {
  if ((value === undefined || value === null) && fallback !== undefined) {
    return fallback;
  }

  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new Error("Quantity must be a whole number of at least 1");
  }

  return value;
};

const getProductObjectId = (productId: string): ObjectId => {
  if (!isObjectIdString(productId)) {
    throw new Error("Invalid product ID");
  }

  return new ObjectId(productId);
};

// Match cart entries for a product whether older data stored the product id
// as a string or as an ObjectId.
const buildCartProductFilter = (
  userId: string,
  productId: string
): Filter<Cart> => {
  const objectId = getProductObjectId(productId);

  return {
    $or: [
      { userId, productId: objectId },
      { userId, productId: productId as unknown as ObjectId },
    ],
  } as Filter<Cart>;
};

const getEffectivePrice = (product: Product): number => {
  const price =
    typeof product.price === "number" && Number.isFinite(product.price)
      ? product.price
      : 0;
  const discountPrice =
    typeof product.discountPrice === "number" &&
    Number.isFinite(product.discountPrice)
      ? product.discountPrice
      : 0;

  return discountPrice > 0 && discountPrice < price ? discountPrice : price;
};

const buildCartSummary = async (userId: string): Promise<CartSummary> => {
  const cartItems = await CartCollection.find({ userId })
    .sort({ createdAt: -1, _id: -1 })
    .toArray();

  if (cartItems.length === 0) {
    return { items: [], totalQuantity: 0, totalPrice: 0 };
  }

  const productVariants: Array<ObjectId | string> = [];
  const seenProductIds = new Set<string>();

  for (const item of cartItems) {
    const id = String(item.productId);

    if (seenProductIds.has(id)) {
      continue;
    }

    seenProductIds.add(id);
    productVariants.push(id);

    if (isObjectIdString(id)) {
      productVariants.push(new ObjectId(id));
    }
  }

  const products = await productCollection
    .find({ _id: { $in: productVariants } } as Filter<Product>)
    .toArray();

  const productsById = new Map(
    products.map((product) => [String(product._id), product])
  );

  const items: CartProductItem[] = [];

  for (const cartItem of cartItems) {
    const productId = String(cartItem.productId);
    const product = productsById.get(productId);

    if (!product) {
      continue;
    }

    const quantity =
      typeof cartItem.quantity === "number" && cartItem.quantity > 0
        ? cartItem.quantity
        : 0;

    if (quantity === 0) {
      continue;
    }

    const price = getEffectivePrice(product);
    const originalPrice =
      typeof product.price === "number" && Number.isFinite(product.price)
        ? product.price
        : price;
    const cartId = cartItem._id ? String(cartItem._id) : "";

    items.push({
      _id: cartId,
      cartId,
      productId,
      name: product.name ?? "",
      image: Array.isArray(product.image) ? (product.image[0] ?? "") : "",
      storeName: product.storeName ?? "",
      ...(product.unit ? { unit: product.unit } : {}),
      price,
      originalPrice,
      quantity,
      lineTotal: roundCurrency(price * quantity),
    });
  }

  const totalQuantity = items.reduce(
    (total, item) => total + item.quantity,
    0
  );
  const totalPrice = roundCurrency(
    items.reduce((total, item) => total + item.lineTotal, 0)
  );

  return { items, totalQuantity, totalPrice };
};

// Add Product to Cart
const addToCart = async (
  userId: string,
  data: AddToCartInput
): Promise<CartSummary> => {
  if (!data || typeof data.productId !== "string") {
    throw new Error("Product ID is required");
  }

  const productObjectId = getProductObjectId(data.productId);
  const quantity = parseQuantity(data.quantity, 1);

  const product = await productCollection.findOne({ _id: productObjectId });

  if (!product || !product.isActive || !product.isAvailable) {
    throw new Error("Product not found");
  }

  const availableStock = Math.max(0, Math.floor(product.stock || 0));
  if (availableStock < 1) {
    throw new Error("This product is out of stock");
  }

  const existingFilter = buildCartProductFilter(userId, data.productId);
  const existingCart = await CartCollection.findOne(existingFilter);
  const currentQuantity = existingCart?.quantity || 0;
  const nextQuantity = currentQuantity + quantity;

  if (nextQuantity > availableStock) {
    throw new Error(`Only ${availableStock} item(s) available in stock`);
  }

  if (existingCart) {
    await CartCollection.updateOne(
      { _id: existingCart._id, userId },
      {
        $set: {
          quantity: nextQuantity,
          updatedAt: new Date(),
        },
      }
    );
  } else {
    const now = new Date();

    await CartCollection.insertOne({
      userId,
      productId: productObjectId,
      quantity,
      createdAt: now,
      updatedAt: now,
    });
  }

  return buildCartSummary(userId);
};

// Get My Cart
const getMyCart = async (userId: string): Promise<CartSummary> => {
  return buildCartSummary(userId);
};

// Update Cart Quantity by Product ID
const updateCart = async (
  userId: string,
  productId: string,
  data: UpdateCartInput
): Promise<CartSummary> => {
  const quantity = parseQuantity(data?.quantity);

  const productObjectId = getProductObjectId(productId);
  const product = await productCollection.findOne({ _id: productObjectId });

  if (!product || !product.isActive || !product.isAvailable) {
    throw new Error("Product not found");
  }

  const availableStock = Math.max(0, Math.floor(product.stock || 0));
  if (quantity > availableStock) {
    throw new Error(
      availableStock > 0
        ? `Only ${availableStock} item(s) available in stock`
        : "This product is out of stock"
    );
  }

  const result = await CartCollection.updateMany(
    buildCartProductFilter(userId, productId),
    {
      $set: {
        quantity,
        updatedAt: new Date(),
      },
    }
  );

  if (result.matchedCount === 0) {
    throw new Error("Cart item not found");
  }

  return buildCartSummary(userId);
};

// Remove Product from Cart by Product ID
const removeFromCart = async (
  userId: string,
  productId: string
): Promise<CartSummary> => {
  await getProductObjectId(productId);

  const result = await CartCollection.deleteMany(
    buildCartProductFilter(userId, productId)
  );

  if (result.deletedCount === 0) {
    throw new Error("Cart item not found");
  }

  return buildCartSummary(userId);
};

export default {
  addToCart,
  getMyCart,
  updateCart,
  removeFromCart,
};
