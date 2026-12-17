import { NestExpressApplication } from '@nestjs/platform-express';
import compression = require('compression');
import helmet from 'helmet';

export function configureApp(app: NestExpressApplication): void {
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(compression());
  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      callback(null, Boolean(origin) && origin === corsOrigin);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });
}
