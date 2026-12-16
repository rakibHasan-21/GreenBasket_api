import { ObjectId } from "mongodb";
import { db } from "../../config/db.js";

export interface Tfeatured {
  _id?: ObjectId;
  name: string;
  image: string;
  storeName: string;
  category: string;
  unit: string;

  price: number;
  discountPrice?: number;
  discountPercentage?: number;

  isAvailable: boolean;
  isFeatured: boolean;
  isActive: boolean;

  createdAt: Date;
  updatedAt?: Date;
}

export const offersCollection = db.collection<Tfeatured>('offers')