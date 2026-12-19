import express, {
  type Express,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import 'dotenv/config'

import routes from "./routes/index.js";

export const app: Express = express();
app.use(
  cors({
    origin: process.env.WEB_URL ?? "http://localhost:3000",
    credentials: true,
  })
)
app.use(express.json());

app.use("/api/v1", routes);

// Home Route
app.get("/", (req: Request, res: Response) => {
  res.send('api call');
});
export default app;