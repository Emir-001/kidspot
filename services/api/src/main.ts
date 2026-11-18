import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger as PinoLogger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { parseTrustProxy, validateEnv } from './config/env';
import { warnIfDevAuthBypass } from './modules/auth/jwt-auth.guard';
import { NoNullBytesPipe } from './common/pipes/no-null-bytes.pipe';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { initSentry } from './observability/sentry';

async function bootstrap(): Promise<void> {
  const envErrors = validateEnv(process.env);
  if (envErrors.length > 0) {
    throw new Error(`Invalid environment:\n - ${envErrors.join('\n - ')}`);
  }

  // No SENTRY_DSN: nothing is initialised and no network request is made.
  const sentryOn = initSentry(process.env);

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  app.useLogger(app.get(PinoLogger));

  warnIfDevAuthBypass(process.env, new Logger('Bootstrap'));
  new Logger('Bootstrap').log(`Sentry error reporting is ${sentryOn ? 'ON' : 'OFF'}.`);

  // Off unless TRUST_PROXY is set: otherwise X-Forwarded-For is spoofable.
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  app.set('trust proxy', trustProxy);
  if (trustProxy !== false) {
    new Logger('Bootstrap').log(`trust proxy = ${String(trustProxy)}`);
  }

  app.use(helmet());
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new NoNullBytesPipe(),
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
      // Implicit conversion is deliberately off: it turns any non-empty string
      // into `true` for boolean fields (e.g. `?openNow=false`, `"consent":"false"`).
      // Query DTOs declare `@Type(() => Number)` / `@Transform` explicitly instead.
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const origins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.enableCors({
    origin: origins.length > 0 ? origins : false,
    credentials: true,
  });

  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  new Logger('Bootstrap').log(`listening on http://localhost:${port}/api/v1`);
}

bootstrap().catch((error) => {
  // eslint-disable-next-line no-console
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
