import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env';
import { connectDB } from './config/db';
import { initSocket } from './services/socket';
import { errorHandler } from './middleware/errorHandler';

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
  const server = http.createServer(app);
  initSocket(server);

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(cors({ origin: env.clientOrigin, credentials: true }));
  app.use(express.json({ limit: '5mb' }));
  app.use(morgan('dev'));

  app.get('/api/v1/health', (_req, res) => {
    res.json({ status: 'ok', service: 'townyaar-api', timestamp: new Date().toISOString() });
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

  app.use(errorHandler);

  server.listen(env.port, () => {
    console.log(`[API] TownYaar server running on http://localhost:${env.port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
