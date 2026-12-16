import { Product, productCollection } from "./products.model.js"

const loadAllProjecuts = ():Promise<Product[]> =>{
    return productCollection.find().toArray()
}
export default {
    loadAllProjecuts
}