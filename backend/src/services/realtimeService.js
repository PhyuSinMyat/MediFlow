import { Server as SocketIOServer } from "socket.io";

// Single global broadcast, no rooms/auth — this is a one-Director-dashboard
// demo. Events carry no business payload; the client just refetches
// GET /api/emergency on receipt, so this layer never duplicates business logic.
let io = null;

export function initRealtime(httpServer, allowedOrigins) {
  io = new SocketIOServer(httpServer, { cors: { origin: allowedOrigins } });
  return io;
}

export function emitUpdate(event, payload = {}) {
  if (io) io.emit(event, payload);
}
