const upstreamTransformer = require('@react-native/metro-babel-transformer');

module.exports.transform = function transform(options) {
  if (options.filename.endsWith('.html')) {
    return upstreamTransformer.transform({
      ...options,
      src: `module.exports = ${JSON.stringify(options.src)};`,
    });
  }
  return upstreamTransformer.transform(options);
};

module.exports.getCacheKey = upstreamTransformer.getCacheKey;
