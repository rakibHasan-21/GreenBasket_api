import { ObjectId } from "mongodb";
import { Product, productCollection } from "./products.model.js";

// All products for Shop Page
const loadAllProducts = (): Promise<Product[]> => {
  return productCollection.find({
    isAvailable: true,
    isActive: true,
  }).toArray();
};

// Featured products
const loadFeaturedProducts = (): Promise<Product[]> => {
  return productCollection.find({
    isAvailable: true,
    isActive: true,
  }).toArray();
};

// Single product details
const loadProductById = async (id: string) => {
  if (!ObjectId.isValid(id)) {
    return null;
  }

  return productCollection.findOne({
    _id: new ObjectId(id),
    isAvailable: true,
    isActive: true,
  });
};

const loadAllOffers = () => {
  return productCollection.find({
    isAvailable: true,
    isActive: true,
    discountPercentage: { $gt: 0 },
  }).toArray();
};


export default {
  loadAllProducts,
  loadFeaturedProducts,
  loadProductById,
  loadAllOffers,
};