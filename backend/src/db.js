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
    try {
      await mongoose.connect(MONGODB_URI);
      console.log(`💾 Connected to MongoDB (${MONGODB_URI.replace(/:\/\/[^@]*@/, "://<credentials>@")})`);
      return;
    } catch (err) {
      console.error("⚠️ Failed to connect to configured MongoDB. Falling back to in-memory MongoDB.", err.message);
      await mongoose.disconnect().catch(() => {});
    }
  }

  memoryServer ??= await MongoMemoryServer.create();
  const uri = memoryServer.getUri();
  await mongoose.connect(uri);
  console.log(`💾 Connected to in-memory MongoDB (${uri})`);
}

// For tests: closes the mongoose connection and, if connectDB() fell back to
// an in-memory instance, stops that mongod child process too. Without this,
// the spawned mongod keeps the Node process's event loop alive indefinitely
// (mongodb-memory-server doesn't unref it), so a test file that only calls
// mongoose.disconnect() hangs forever instead of exiting.
export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = undefined;
  }
}

