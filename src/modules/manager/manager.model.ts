import { productCollection } from "../products/products.model.js";

export const getManagerProducts = async (storeId: string) => {
  return await productCollection.find({ storeId }).toArray();
};