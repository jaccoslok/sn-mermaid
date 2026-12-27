jest.mock('@react-native/metro-babel-transformer', () => ({
  transform: jest.fn(options => options),
  getCacheKey: jest.fn(),
}));

const transformer = require('../html-transformer');

test('embeds HTML as a JavaScript string without interpreting its contents', () => {
  const html = '<script>const text = "quoted\\ntext";</script>';
  const result = transformer.transform({filename: 'preview.html', src: html});
  expect(result.src).toBe(`module.exports = ${JSON.stringify(html)};`);
});

test('leaves other source files unchanged', () => {
  const input = {filename: 'App.tsx', src: 'export default 1;'};
  expect(transformer.transform(input)).toBe(input);
});

test('Metro resolves HTML as source instead of an asset', () => {
  const config = require('../metro.config');
  expect(config.resolver.sourceExts).toContain('html');
  expect(config.resolver.assetExts).not.toContain('html');
});
