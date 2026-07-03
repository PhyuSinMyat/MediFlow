import mongoose from "mongoose";

export async function connectDB() {
  // Read at call time, not module-load time — dotenv.config() in the entry
  // file must run first, and ESM import evaluation order would otherwise
  // read process.env.MONGODB_URI before it's populated.
  const MONGODB_URI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/efar";
  mongoose.connection.on("error", (err) => console.error("❌ MongoDB connection error:", err.message));
  await mongoose.connect(MONGODB_URI);
  console.log(`💾 Connected to MongoDB (${MONGODB_URI.replace(/:\/\/[^@]*@/, "://<credentials>@")})`);
}
