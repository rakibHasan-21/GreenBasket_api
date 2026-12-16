import { Request, Response } from "express";
import ProductService from "./Product.service.js";

export const getAllProducts = async(req:Request, res:Response) =>{
    const product = await ProductService.loadAllProjecuts()
    res.send(product)
}
export default {
    getAllProducts
}