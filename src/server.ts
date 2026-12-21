import "dotenv/config";
import { app } from "./app.js";
import { connectToMongoDB } from "./config/db.js";

const port = Number(process.env.PORT) || 5000;

async function startServer(): Promise<void> {
  await connectToMongoDB();
  app.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
  });
}

if (!process.env.VERCEL) {
  void startServer().catch((error: unknown) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });
}

export default async function handler(
  req: Parameters<typeof app>[0],
  res: Parameters<typeof app>[1]
): Promise<void> {
  await connectToMongoDB();
  app(req, res);
}