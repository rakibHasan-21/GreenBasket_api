import { ObjectId } from "mongodb";
import { Product, productCollection } from "./products.model.js";

const loadAllProjecuts = (): Promise<Product[]> => {
  return productCollection.find().toArray();
};

const loadProductById = async (id: string) => {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  return productCollection.findOne({
    _id?:String new ObjectId(id),
  });
};

export default {
  loadAllProjecuts,
  loadProductById,
};