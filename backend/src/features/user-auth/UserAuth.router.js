import { Router } from "express";
import { userAuthController } from "./UserAuth.controller.js";

const userAuthRouter = Router();

userAuthRouter.post("/register", userAuthController.register);

export default userAuthRouter;
