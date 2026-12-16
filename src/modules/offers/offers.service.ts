import { offersCollection, Tfeatured } from "./featured.model.js";


const loadAllOffers= async ():Promise<Tfeatured[]>=>{
    return offersCollection.find().toArray()
}
export default {
    loadAllOffers
}