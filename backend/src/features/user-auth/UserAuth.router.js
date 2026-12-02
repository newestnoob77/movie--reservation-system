import { Router } from "express";
import { userAuthController } from "./UserAuth.controller.js";

const userAuthRouter = Router();

userAuthRouter.post("/register", userAuthController.register);
userAuthRouter.post("/login", userAuthController.login);

export default userAuthRouter;
