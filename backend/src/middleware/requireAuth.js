import jwt from "jsonwebtoken";
import { AuthError } from "./ApplicationErrorHandler.js";
import { UserModel } from "../features/user-auth/UserModel.js";

export const RequireAuth = async(req,res,next)=> {
    const [scheme,token] = (req.headers.authorization || "").split(" ");
    if(scheme !== "Bearer" || !token) throw new AuthError("Missing or invalid token");
    const payload = jwt.verify(token, process.env.JWT_SECRET,{algorithms:["HS256"]});
    const user = await UserModel.findById(payload.userId);
    if(!user) throw new AuthError("User no longer exists");

    req.user = user;
    next();
}