import express, {
  type Express,
  type Request,
  type Response,
} from "express";
import cors from "cors";

import routes from "./routes/index.js";

export const app: Express = express();
app.use(cors())
app.use(express.json());

// API Routes
app.use("/api/v1", routes);

// Home Route
app.get("/", (req: Request, res: Response) => {
  res.send("Hello World!");
});