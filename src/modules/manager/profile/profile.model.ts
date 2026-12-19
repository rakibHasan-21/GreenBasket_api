import { db } from "../../../config/db.js";
import type { Collection, Document } from "mongodb";

export interface ManagerProfile extends Document {
  name?: string;
  email?: string;
  phone?: string;
  image?: string;
  address?: string;
  updatedAt?: Date;
}

export interface ManagerProfileUpdateInput {
  name?: string;
  phone?: string;
  image?: string;
  address?: string;
}

export const managerCollection: Collection<ManagerProfile> =
  db.collection<ManagerProfile>("user");
