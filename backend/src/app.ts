import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { apiLimiter } from './middleware/rateLimiter';
import { notFound, errorHandler } from './middleware/errorHandler';
import routes from './routes';

const app = express();

const allowedOrigins = env.FRONTEND_URL.split(',').map((o) => o.trim()).filter(Boolean);

app.set('trust proxy', 1);
app.use(helmet());
app.use(compression());
app.use(
  cors({
    origin: allowedOrigins.length === 1 ? allowedOrigins[0] : allowedOrigins,
    credentials: true,
  }),
);
app.use(pinoHttp({ logger }));
app.use(apiLimiter);

// Razorpay webhook requires raw body for HMAC-SHA256 signature verification
app.use('/api/webhooks/razorpay', express.raw({ type: 'application/json', limit: '100kb' }));

// Standard JSON parser for all other routes
app.use(express.json({ limit: '100kb' }));

// API routes
app.use('/api', routes);

// 404 & global error handler (must be mounted last)
app.use(notFound);
app.use(errorHandler);

export default app;
