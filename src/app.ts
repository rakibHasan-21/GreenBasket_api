import express, {
  type Express,
  type Request,
  type Response,
} from "express";
import cors from "cors";

import routes from "./routes/index.js";
// import authRouter from "./routes/auth.route.js";

export const app: Express = express();
app.use(
  cors({
    origin: process.env.WEB_URL ?? "http://localhost:3000",
    credentials: true,
  })
)
app.use(express.json());

// API Routes

// app.use(
//   cors({
//     origin: "http://localhost:3000",
//     credentials: true,
//   })
// );

// Better Auth Route
// app.use("/api/auth", authRouter);
app.use("/api/v1", routes);

// Home Route
app.get("/", (req: Request, res: Response) => {
  res.send("Hello World!");
});