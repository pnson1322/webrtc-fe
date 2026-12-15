const { getDefaultConfig } = require('expo/metro-config');
const { createLocalApiProxy } = require('./scripts/local-api-proxy');

const config = getDefaultConfig(__dirname);
const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim() || process.env.API_URL?.trim();

if (process.env.EXPO_PUBLIC_WEB_API_PROXY === '1' && apiUrl) {
  const proxy = createLocalApiProxy(apiUrl);
  const enhanceMiddleware = config.server.enhanceMiddleware;
  config.server.enhanceMiddleware = (middleware, server) => {
    const nextMiddleware = enhanceMiddleware(middleware, server);
    return (req, res, next) => proxy(req, res, () => nextMiddleware(req, res, next));
  };
}

module.exports = config;
