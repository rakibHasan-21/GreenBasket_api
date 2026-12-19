import { Router } from "express";
import { getProfile, updateProfile } from "./profile.controller.js";

const profileRouter = Router();

profileRouter.get("/", getProfile);
profileRouter.patch("/", updateProfile);

export default profileRouter;