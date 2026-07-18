const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const morgan = require('morgan');
const swaggerUi = require('swagger-ui-express');

const env = require('./config/env');
const passport = require('./config/passport');
const swaggerSpec = require('./config/swagger');
const logger = require('./utils/logger');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const apiRoutes = require('./routes');
const webhookRoutes = require('./routes/webhook.routes');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1); // needed behind Render/Vercel/Railway/Cloud load balancers for correct IPs & secure cookies

// ------------------------------------------------------------
// Security headers
// ------------------------------------------------------------
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }, // allow the static frontend to load images/assets
  })
);

// ------------------------------------------------------------
// CORS — allow the PrepWise frontend (and configured extra origins) to call this API with credentials
// ------------------------------------------------------------
const allowedOrigins = [env.clientUrl, ...(process.env.EXTRA_CORS_ORIGINS || '').split(',').filter(Boolean)];
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`Origin ${origin} is not allowed by CORS`));
    },
    credentials: true,
  })
);

// ------------------------------------------------------------
// Webhooks need the RAW request body for signature verification, so this
// is mounted BEFORE the global JSON body parser below.
// ------------------------------------------------------------
app.use('/api/v1/webhooks', webhookRoutes);

// ------------------------------------------------------------
// Standard body parsing / compression / logging
// ------------------------------------------------------------
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(compression());
app.use(
  morgan(env.nodeEnv === 'production' ? 'combined' : 'dev', {
    stream: { write: (msg) => logger.info(msg.trim()) },
  })
);

app.use(passport.initialize());

// ------------------------------------------------------------
// Rate limiting (global — individual routers add stricter limits for auth/AI)
// ------------------------------------------------------------
app.use('/api/', apiLimiter);

// ------------------------------------------------------------
// Health check (used by Render/Railway/uptime monitors)
// ------------------------------------------------------------
app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'prepwise-api', timestamp: new Date().toISOString() });
});

// ------------------------------------------------------------
// API docs
// ------------------------------------------------------------
app.use('/api/v1/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { customSiteTitle: 'PrepWise API Docs' }));
app.get('/api/v1/openapi.json', (req, res) => res.json(swaggerSpec));

// ------------------------------------------------------------
// API routes
// ------------------------------------------------------------
app.use('/api/v1', apiRoutes);

// ------------------------------------------------------------
// 404 + centralized error handling
// ------------------------------------------------------------
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
