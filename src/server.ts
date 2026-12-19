import { app } from "./app.js";
import { connectToMongoDB } from "./config/db.js";

const port = Number(process.env.PORT) || 5000;

app.listen(port, () => {
  console.log(`Example app listening on port ${port}`);
  connectToMongoDB()
});