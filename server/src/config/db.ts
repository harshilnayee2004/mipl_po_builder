import mongoose from 'mongoose';

export let isDbConnected = false;

export const connectDB = async (): Promise<void> => {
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
    const conn = await mongoose.connect(connStr, { serverSelectionTimeoutMS: 2000 });
    isDbConnected = true;
    console.log(`[Database] MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    isDbConnected = false;
    console.warn(`[Database] MongoDB Connection Warning: ${(error as Error).message}`);
    console.warn('[Database] Server will handle API requests gracefully without hanging when DB is offline.');
  }
};
