import mongoose from 'mongoose';
import dns from 'dns';

export let isDbConnected = false;

export const connectDB = async (): Promise<void> => {
  // Configure reliable public DNS servers to resolve MongoDB SRV records on Windows networks
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
  } catch (dnsErr) {
    // Ignore if environment doesn't support changing DNS servers
  }

  // Disable query buffering so requests don't hang if MongoDB is offline
  mongoose.set('bufferCommands', false);

  // Catch connection errors to prevent unhandled process crashes when DB is offline
  mongoose.connection.on('error', (err) => {
    isDbConnected = false;
    console.warn(`[Database] Connection Event Error: ${err.message}`);
  });

  try {
    const connStr = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/po-builder';
    console.log(`[Database] Connecting to target: ${connStr.replace(/:([^@]+)@/, ':****@')}`);
    const conn = await mongoose.connect(connStr, { serverSelectionTimeoutMS: 5000 });
    isDbConnected = true;
    console.log(`[Database] MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    isDbConnected = false;
    console.warn(`[Database] MongoDB Connection Warning: ${(error as Error).message}`);
    console.warn('[Database] Server will handle API requests gracefully without hanging when DB is offline.');
  }
};
