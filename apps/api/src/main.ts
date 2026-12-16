import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  const config = app.get(ConfigService);

  if (config.get<string>('TRUST_PROXY') === 'true') {
    app.getHttpAdapter().getInstance().set('trust proxy', 1);
  }
  const corsOrigin = config.get<string>('CORS_ORIGIN');
  const allowedOrigins = corsOrigin
    ? corsOrigin
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];

  // Fail closed: when no allowed origin is configured, browser CORS
  // requests are rejected. Same-origin web/API calls still work.
  app.enableCors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  });

  app.use(
    (_request: Request, response: Response, next: NextFunction) => {
      response.setHeader('X-Content-Type-Options', 'nosniff');
      response.setHeader('Cache-Control', 'no-store');
      response.setHeader('X-Frame-Options', 'DENY');
      response.setHeader(
        'Referrer-Policy',
        'strict-origin-when-cross-origin',
      );
      response.setHeader(
        'Permissions-Policy',
        'camera=(), microphone=(), geolocation=()',
      );

      if (config.get<string>('NODE_ENV') === 'production') {
        response.setHeader(
          'Strict-Transport-Security',
          'max-age=63072000; includeSubDomains; preload',
        );
      }

      next();
    },
  );

  app.setGlobalPrefix('api');

  const port = Number(config.get<string>('PORT') ?? 3001);
  await app.listen(port);
  Logger.log(
    `Nawba API listening on http://localhost:${port}/api`,
    'Bootstrap',
  );
}

void bootstrap();
