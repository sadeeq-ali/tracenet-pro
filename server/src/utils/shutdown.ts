import type { Server } from 'node:http';
import { disconnectDatabase } from '../config/database.js';

export function handleShutdown(server: Server) {
  let stopping = false;

  function stop(exitCode = 0) {
    if (stopping) return;
    stopping = true;

    const timer = setTimeout(() => process.exit(1), 10000);
    timer.unref();

    server.close(async () => {
      try {
        await disconnectDatabase();
        process.exit(exitCode);
      } catch {
        console.error('Could not close the database connection.');
        process.exit(1);
      }
    });
  }

  server.on('error', () => {
    console.error('Could not start the server. Check whether PORT is already in use.');
    stop(1);
  });
  process.on('SIGINT', () => stop());
  process.on('SIGTERM', () => stop());
}
