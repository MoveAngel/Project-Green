import { buildApp } from './app.js';

async function start() {
  const { app, env, store } = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info(`Received ${signal}, shutting down gracefully...`);
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: env.PORT, host: env.HOST });
  app.log.info(
    `WebGIS Kabupaten Bogor API ready at http://${env.HOST}:${env.PORT} (${store.districts.length} districts, ${store.landmarksGeoJson.features.length} landmarks)`,
  );
}

start().catch((err) => {
  console.error('Failed to start backend server:', err);
  process.exit(1);
});
