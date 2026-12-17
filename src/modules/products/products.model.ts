import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";

export interface Product {
  _id?: ObjectId;
  name: string;
  description: string;
  image: string[];

  storeName: string;
  category: string;
  unit: string;

  price: number;
  discountPrice: number;
  discountPercentage: number;

  isAvailable: boolean;
  isFeatured: boolean;
  isActive: boolean;

  stock: number;

  createdAt?: Date;
  updatedAt?: Date;
}
export const productCollection = db.collection<Product>('Product')