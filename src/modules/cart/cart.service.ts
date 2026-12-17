
import { ObjectId } from "mongodb";
import {
  CartCollection,
  AddToCartInput,
  UpdateCartInput,
} from "./cart.model.js";

// Add Product to Cart
const addToCart = async (userId: string, data: AddToCartInput) => {
  if (!ObjectId.isValid(data.productId)) {
    throw new Error("Invalid product ID");
  }

  if (!Number.isInteger(data.quantity) || data.quantity < 1) {
    throw new Error("Quantity must be at least 1");
  }

  const productId = new ObjectId(data.productId);

  const existingCart = await CartCollection.findOne({
    userId,
    productId,
  });

  if (existingCart) {
    await CartCollection.updateOne(
      { _id: existingCart._id, userId },
      {
        $inc: { quantity: data.quantity },
        $set: { updatedAt: new Date() },
      }
    );

    return await CartCollection.findOne({
      _id: existingCart._id,
      userId,
    });
  }

  const newCart = {
    userId,
    productId,
    quantity: data.quantity,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const result = await CartCollection.insertOne(newCart);

  return {
    ...newCart,
    _id: result.insertedId,
  };
};

// Get My Cart
const getMyCart = async (userId: string) => {
  return await CartCollection.find({ userId }).toArray();
};

// Update Cart Quantity
const updateCart = async (
  userId: string,
  cartId: string,
  data: UpdateCartInput
) => {
  if (!ObjectId.isValid(cartId)) {
    throw new Error("Invalid cart ID");
  }

  if (!Number.isInteger(data.quantity) || data.quantity < 1) {
    throw new Error("Quantity must be at least 1");
  }

  const result = await CartCollection.updateOne(
    {
      _id: new ObjectId(cartId),
      userId,
    },
    {
      $set: {
        quantity: data.quantity,
        updatedAt: new Date(),
      },
    }
  );

  if (result.matchedCount === 0) {
    throw new Error("Cart item not found");
  }

  return await CartCollection.findOne({
    _id: new ObjectId(cartId),
    userId,
  });
};

// Remove Product from Cart
const removeFromCart = async (userId: string, cartId: string) => {
  if (!ObjectId.isValid(cartId)) {
    throw new Error("Invalid cart ID");
  }

  const result = await CartCollection.deleteOne({
    _id: new ObjectId(cartId),
    userId,
  });

  if (result.deletedCount === 0) {
    throw new Error("Cart item not found");
  }

  return { message: "Product removed from cart successfully" };
};

export default {
  addToCart,
  getMyCart,
  updateCart,
  removeFromCart,
};
