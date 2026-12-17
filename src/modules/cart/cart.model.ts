
import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";

export interface Cart {
  _id?: ObjectId;
  userId: string;
  productId: ObjectId;
  quantity: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface AddToCartInput {
  productId: string;
  quantity: number;
}

export interface UpdateCartInput {
  quantity: number;
}
export const CartCollection = db.collection<Cart>('Carts')