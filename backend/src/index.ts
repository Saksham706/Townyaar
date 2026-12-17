import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import mongoose from 'mongoose';
import { env } from './config/env';
import { connectDB } from './config/db';
import { initSocket } from './services/socket';
import { errorHandler } from './middleware/errorHandler';
import { globalApiLimiter, sanitizeInput } from './middleware/security';

import authRoutes from './routes/auth';
import configRoutes from './routes/config';
import uploadRoutes from './routes/uploads';
import cityRoutes from './routes/cities';
import categoryRoutes from './routes/categories';
import masterCatalogRoutes from './routes/masterCatalog';
import storeRoutes from './routes/stores';
import productRoutes from './routes/products';
import addressRoutes from './routes/addresses';
import orderRoutes from './routes/orders';
import riderRoutes from './routes/riders';
import ledgerRoutes from './routes/ledger';
import adminRoutes from './routes/admin';
import aiRoutes from './routes/ai';

async function bootstrap() {
  await connectDB();

  const app = express();
  app.disable('x-powered-by');
  if (env.trustProxy > 0) {
    app.set('trust proxy', env.trustProxy);
  }

  const server = http.createServer(app);
  initSocket(server);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      hsts: env.isProduction
        ? { maxAge: 31536000, includeSubDomains: true, preload: true }
        : false,
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          return callback(null, true);
        }
        if (env.allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false, limit: '2mb' }));
  app.use(sanitizeInput);
  app.use(morgan(env.isProduction ? 'combined' : 'dev'));
  app.use('/api', globalApiLimiter);

  app.get('/api/v1/health', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    res.status(dbReady ? 200 : 503).json({
      status: dbReady ? 'ok' : 'degraded',
      service: 'townyaar-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/config', configRoutes);
  app.use('/api/v1/uploads', uploadRoutes);
  app.use('/api/v1/cities', cityRoutes);
  app.use('/api/v1/categories', categoryRoutes);
  app.use('/api/v1/master-catalog', masterCatalogRoutes);
  app.use('/api/v1/stores', storeRoutes);
  app.use('/api/v1/products', productRoutes);
  app.use('/api/v1/addresses', addressRoutes);
  app.use('/api/v1/orders', orderRoutes);
  app.use('/api/v1/riders', riderRoutes);
  app.use('/api/v1/ledger', ledgerRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/ai', aiRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(errorHandler);

  server.listen(env.port, () => {
    console.log(`[API] TownYaar server running on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = (signal: string) => {
    console.log(`[API] ${signal} received, shutting down gracefully...`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
