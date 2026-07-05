import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

let memoryServer;

export async function connectDB() {
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  mongoose.connection.on("error", (err) => console.error("❌ MongoDB connection error:", err.message));

  // Prefer an explicit MongoDB URI when provided; otherwise fall back to an
  // ephemeral local MongoDB instance for development so the backend can boot
  // without a separate database installation.
  const MONGODB_URI = process.env.MONGODB_URI || process.env.MONGO_URI;

  if (MONGODB_URI) {
    await mongoose.connect(MONGODB_URI);
    console.log(`💾 Connected to MongoDB (${MONGODB_URI.replace(/:\/\/[^@]*@/, "://<credentials>@")})`);
    return;
  }

  memoryServer ??= await MongoMemoryServer.create();
  const uri = memoryServer.getUri();
  await mongoose.connect(uri);
  console.log(`💾 Connected to in-memory MongoDB (${uri})`);
}
