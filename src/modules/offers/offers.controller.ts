import { Request, Response } from "express";
import offersService from "./offers.service.js";

const getAllOffers = async (req: Request,res:Response) =>{
    const featured = await offersService.loadAllOffers()
   res.send(featured)
}
export default {
    getAllOffers
}