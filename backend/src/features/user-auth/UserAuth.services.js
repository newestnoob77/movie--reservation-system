import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { UserModel } from "./UserModel.js";
import { validate } from "../../utils/validate.js";
import { AuthError, ConflictError } from "../../middleware/ApplicationErrorHandler.js";

const registerSchema = z.object({
  userName: z
    .string({ error: "Username is required" })
    .trim()
    .min(3, "Username must contain at least 3 characters")
    .max(100, "Username must be at most 100 characters"),
  email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .max(255, "Email must be at most 255 characters")
    .pipe(z.email("Invalid email address")),
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must contain at least 8 characters")
    .max(72, "Password must be at most 72 characters"),
});
const loginSchema = z.object({
   email: z
    .string({ error: "Email is required" })
    .trim()
    .toLowerCase()
    .max(255, "Email must be at most 255 characters")
    .pipe(z.email("Invalid email address")),
  password: z
    .string({ error: "Password is required" })
    .min(8, "Password must contain at least 8 characters")
    .max(72, "Password must be at most 72 characters"),
})
function signToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is not set");
  }
  return jwt.sign({ userId: user.id, role: user.role }, secret, {
    expiresIn: "1d",
  });
}

export const userAuthService = {
  async register(input) {
    const { userName, email, password } = validate(registerSchema, input);
    const passwordHash = await bcrypt.hash(password, 12);

    let user;
    try {
      user = await UserModel.create({ userName, email, passwordHash });
    } catch (err) {
      if (err.code === "23505") {
        throw new ConflictError("Email already in use");
      }
      throw err;
    }

    return {
      user,
      token: signToken(user),
    };
  },

  async login(input) {
    const { email, password } = validate(loginSchema, input);
    const user = await UserModel.findByEmail(email);
    // Same message for unknown email and wrong password, so attackers can't probe which emails exist.
    if (!user) throw new AuthError("Invalid email or password");

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) throw new AuthError("Invalid email or password");

    const { password_hash, ...safeUser } = user;
    return {
      user: safeUser,
      token: signToken(safeUser),
    };
  },
};

export default userAuthService;