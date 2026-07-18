const cloudinary = require('cloudinary').v2;
const env = require('../config/env');
const logger = require('../utils/logger');

let configured = false;
function ensureConfigured() {
  if (configured) return;
  const { cloudName, apiKey, apiSecret } = env.storage.cloudinary;
  if (cloudName && apiKey && apiSecret) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret });
  }
  configured = true;
}

/**
 * Uploads a file buffer (from Multer memory storage) to Cloudinary and
 * returns the secure URL. Falls back to a fake local reference if Cloudinary
 * isn't configured, so uploads still "work" end-to-end in a demo/dev setup.
 */
async function uploadBuffer(buffer, { folder = 'prepwise', resourceType = 'auto' } = {}) {
  ensureConfigured();
  if (!env.storage.cloudinary.cloudName) {
    logger.warn('[storage] Cloudinary not configured — returning a simulated URL');
    return { url: `https://simulated-storage.local/${folder}/${Date.now()}`, simulated: true };
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder, resource_type: resourceType },
      (err, result) => {
        if (err) return reject(err);
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );
    stream.end(buffer);
  });
}

/**
 * OCR stand-in: extracts text from an uploaded homework image/PDF.
 * Swap this for a real OCR provider (Google Cloud Vision, AWS Textract,
 * Tesseract.js) — the AI Homework Helper controller only depends on this
 * function returning `{ text }`.
 */
async function extractTextFromFile(buffer, mimetype) {
  logger.info(`[ocr] simulated OCR run on a ${mimetype} file (${buffer.length} bytes)`);
  return {
    text: '(OCR not configured in this environment — wire up Google Cloud Vision / AWS Textract / Tesseract.js in storage.service.js#extractTextFromFile. For now, pass the question text directly in the "prompt" field.)',
    simulated: true,
  };
}

module.exports = { uploadBuffer, extractTextFromFile };
