import "dotenv/config";
import { MongoClient } from "mongodb";

const client = new MongoClient(
  `mongodb://${process.env.MONGODB_NAME}:${process.env.MONGODB_PASS}@ac-j4kujpk-shard-00-00.borlllh.mongodb.net:27017,ac-j4kujpk-shard-00-01.borlllh.mongodb.net:27017,ac-j4kujpk-shard-00-02.borlllh.mongodb.net:27017/?ssl=true&replicaSet=atlas-85iobn-shard-0&authSource=admin`
);

let connectionPromise: Promise<MongoClient> | null = null;

export async function connectToMongoDB() {
  if (!connectionPromise) {
    connectionPromise = client.connect().catch((error) => {
      connectionPromise = null;
      throw error;
    });
  }

  return connectionPromise;
}

export const db = client.db("GreenBasket");