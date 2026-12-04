const { ValidationPipe } = require('@nestjs/common');
const { NestFactory } = require('@nestjs/core');
const { ExpressAdapter } = require('@nestjs/platform-express');
const express = require('express');
const helmet = require('helmet');
const { AppModule } = require('../dist/app.module');

const server = express();
let initialized = false;

module.exports = async function handler(req, res) {
  try {
    if (!initialized) {
      const app = await NestFactory.create(AppModule, new ExpressAdapter(server));
      app.use(helmet());
      app.enableCors({ origin: true, credentials: true });
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          transform: true,
        }),
      );
      await app.init();
      initialized = true;
    }
    return server(req, res);
  } catch (err) {
    console.error('Vercel NestJS init error:', err);
    res.status(500).json({ error: err.message || 'API initialization failed' });
  }
};
