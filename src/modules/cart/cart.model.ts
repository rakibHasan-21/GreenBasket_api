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
  quantity?: number;
}

export interface UpdateCartInput {
  quantity: number;
}

export interface CartProductItem {
  _id: string;
  cartId: string;
  productId: string;
  name: string;
  image: string;
  storeName: string;
  unit?: string;
  price: number;
  originalPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface CartSummary {
  items: CartProductItem[];
  totalQuantity: number;
  totalPrice: number;
}

export interface CartApiResponse {
  success: boolean;
  message: string;
  data?: CartSummary;
}

export const CartCollection = db.collection<Cart>("Carts");
