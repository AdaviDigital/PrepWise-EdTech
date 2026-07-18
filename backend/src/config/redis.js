const Redis = require('ioredis');
const env = require('./env');
const logger = require('../utils/logger');

let redis;

try {
  redis = new Redis(env.redis.url, {
    maxRetriesPerRequest: 2,
    lazyConnect: false,
    retryStrategy(times) {
      if (times > 5) {
        logger.warn('[redis] giving up reconnecting after 5 attempts');
        return null; // stop retrying
      }
      return Math.min(times * 200, 2000);
    },
  });

  redis.on('error', (err) => {
    logger.warn(`[redis] connection error: ${err.message}`);
  });

  redis.on('connect', () => {
    logger.info('[redis] connected');
  });
} catch (err) {
  logger.warn(`[redis] failed to initialize: ${err.message}`);
  redis = null;
}

module.exports = redis;
