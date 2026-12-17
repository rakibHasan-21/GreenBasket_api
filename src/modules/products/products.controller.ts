import { Request, Response } from "express";
import ProductService from "./Product.service.js";

const getAllProducts = async(req:Request, res:Response) =>{
    const product = await ProductService.loadAllProjecuts()
    res.send(product)
}


const getProductById = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;

    const product = await ProductService.loadProductById(id);

    if (!product) {
      return res.status(404).send({
        success: false,
        message: "Product not found",
      });
    }

    res.status(200).send({
      success: true,
      data: product,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Failed to fetch product",
    });
  }
};
export default {
    getAllProducts,
    getProductById
}
