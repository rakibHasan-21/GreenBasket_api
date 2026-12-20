import express, {
  type Express,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import 'dotenv/config'

import routes from "./routes/index.js";
import checkoutController from "./modules/checkout/checkout.controller.js";

export const app: Express = express();
app.use(
  cors({
    origin: true,
    credentials: true,
  })
)

// Stripe needs the exact raw request body to verify webhook signatures, so
// this route must be registered before the global JSON parser below.
app.post(
  "/api/v1/payments/webhook",
  express.raw({ type: "application/json" }),
  checkoutController.stripeWebhook
);

app.use(express.json());

app.use("/api/v1", routes);

// Home Route
app.get("/", (req: Request, res: Response) => {
  res.send('api call');
});
export default app;