import { productCollection } from "../products/products.model.js";

export const getTotalProducts = async () => {
  return await productCollection.countDocuments();
};