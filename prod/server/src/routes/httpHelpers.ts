import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ZodType, ZodTypeDef } from 'zod';
import type { ApiErrorEnvelope } from '../../../shared/src/index.js';

export function sendApiError(
  reply: FastifyReply,
  statusCode: number,
  code: string,
  message: string,
  requestId?: string,
  details?: unknown,
) {
  const payload: ApiErrorEnvelope = {
    error: {
      code,
      message,
      statusCode,
      ...(requestId ? { requestId } : {}),
      ...(details !== undefined ? { details } : {}),
    },
  };
  return reply.code(statusCode).send(payload);
}

export function parseQuery<T>(
  schema: ZodType<T, ZodTypeDef, unknown>,
  request: FastifyRequest,
  reply: FastifyReply,
): T | undefined {
  const parsed = schema.safeParse(request.query);
  if (!parsed.success) {
    sendApiError(
      reply,
      400,
      'INVALID_QUERY_PARAMETERS',
      'Parameter kueri tidak valid.',
      request.id,
      parsed.error.flatten().fieldErrors,
    );
    return undefined;
  }
  return parsed.data;
}

export function handleConditionalEtag(
  request: FastifyRequest,
  reply: FastifyReply,
  etag: string,
  cacheControl: string,
): boolean {
  reply.header('ETag', etag);
  reply.header('Cache-Control', cacheControl);
  const ifNoneMatch = request.headers['if-none-match'];
  if (ifNoneMatch && ifNoneMatch === etag) {
    reply.code(304).send();
    return true;
  }
  return false;
}
