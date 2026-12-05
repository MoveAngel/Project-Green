import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../server/src/app.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'server/data'),
    path.resolve(__dirname, '../server/data'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, 'kecamatan.geojson'))) {
      return candidate;
    }
  }
  return candidates[0]!;
}

let appPromise: Promise<FastifyInstance> | null = null;

function getApp(): Promise<FastifyInstance> {
  if (!appPromise) {
    appPromise = buildApp({
      dataDir: resolveDataDir(),
      logger: false,
    })
      .then(async ({ app }) => {
        await app.ready();
        return app;
      })
      .catch((err) => {
        appPromise = null;
        throw err;
      });
  }
  return appPromise;
}

/**
 * Vercel Serverless Function adapter for all `/api/*` and `/api/v1/*` endpoints.
 * Caches a singleton Fastify instance (with SpatialStore + TTL-LRU cache) across
 * warm invocations and awaits response completion before returning.
 */
export default async function handler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const app = await getApp();

  await new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      res.off('finish', onDone);
      res.off('close', onDone);
      res.off('error', onError);
    };
    const onDone = () => {
      cleanup();
      resolve();
    };
    const onError = (err: Error) => {
      cleanup();
      reject(err);
    };

    res.on('finish', onDone);
    res.on('close', onDone);
    res.on('error', onError);

    app.server.emit('request', req, res);
  });
}
