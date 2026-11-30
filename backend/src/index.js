import "dotenv/config";
import express from "express";
import { connectDB } from "../config/db.js";
import userAuthRouter from "./features/user-auth/UserAuth.router.js";
import { notFoundHandler, applicationErrorHandler } from "./middleware/ApplicationErrorHandler.js";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get("/", (req, res) => {
  res.json({ message: "Welcome to the Movie Reservation System API" });
});

app.use("/api/auth", userAuthRouter);

app.use(notFoundHandler);
app.use(applicationErrorHandler);
async function startServer() {
  try {
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server is listening on port ${PORT}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    process.exit(1);
  }
}

startServer();
