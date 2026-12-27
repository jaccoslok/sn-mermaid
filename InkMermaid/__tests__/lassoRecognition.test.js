const mockHasPermission = jest.fn();
const mockRequestPermission = jest.fn();
const mockGetLassoElements = jest.fn();
const mockGetCurrentFilePath = jest.fn();
const mockGetCurrentPageNum = jest.fn();
const mockGetPageSize = jest.fn();
const mockRecognizeElements = jest.fn();
const mockRecycleElement = jest.fn();

jest.mock('sn-plugin-lib', () => ({
  PluginManager: {
    hasPermission: (...args) => mockHasPermission(...args),
    requestPermission: (...args) => mockRequestPermission(...args),
  },
  PluginCommAPI: {
    getLassoElements: (...args) => mockGetLassoElements(...args),
    getCurrentFilePath: (...args) => mockGetCurrentFilePath(...args),
    getCurrentPageNum: (...args) => mockGetCurrentPageNum(...args),
    recognizeElements: (...args) => mockRecognizeElements(...args),
    recycleElement: (...args) => mockRecycleElement(...args),
  },
  PluginFileAPI: {
    getPageSize: (...args) => mockGetPageSize(...args),
  },
}));

const {normalizeMermaidText, recognizeLasso} = require('../lassoRecognition');

beforeEach(() => {
  jest.resetAllMocks();
  mockHasPermission.mockResolvedValue(1);
  mockGetCurrentFilePath.mockResolvedValue({success: true, result: '/Note/a.note'});
  mockGetCurrentPageNum.mockResolvedValue({success: true, result: 0});
  mockGetPageSize.mockResolvedValue({success: true, result: {width: 1404, height: 1872}});
});

test('normalizes OCR arrows and quotes without changing other Mermaid arrows', () => {
  expect(normalizeMermaidText('A—>B\nB->C\nC-->D\nA->>B\nA-->>B\n“yes” ‘no’')).toBe(
    'A-->B\nB-->C\nC-->D\nA->>B\nA-->>B\n"yes" \'no\'',
  );
});

test('normalizes a flowchart header, arrow glyphs and explicit decision nodes', () => {
  expect(normalizeMermaidText(
    'FLOW CHART lr\nA[Start] → B[Decision: Ready?]\nB -->|Yes| C[Done]',
  )).toBe('flowchart LR\nA[Start] --> B{Ready?}\nB -->|Yes| C[Done]');
});

test('uses Mermaid sequence syntax for arrows while preserving message text', () => {
  expect(normalizeMermaidText(
    'SEQUENCE DIAGRAM\nAlice → Bob: Follow A → B\nBob->Alice: OK\nBob-->>Alice: Done',
  )).toBe(
    'sequenceDiagram\nAlice ->> Bob: Follow A → B\nBob->>Alice: OK\nBob-->>Alice: Done',
  );
});

test('handles common OCR arrow variants', () => {
  expect(normalizeMermaidText('graph TD\nA ⇒ B\nB ⟹ C\nC –> D')).toBe(
    'graph TD\nA --> B\nB --> C\nC --> D',
  );
});

test('preserves labels, comments, unrelated brackets, and mindmaps', () => {
  expect(normalizeMermaidText(
    'FLOWCHART TD\n%% A → B\nA["A → B"] → B[Decision making]\nB -->|A → B| C[End]',
  )).toBe(
    'flowchart TD\n%% A → B\nA["A → B"] --> B[Decision making]\nB -->|A → B| C[End]',
  );
  expect(normalizeMermaidText('MIND MAP\n  root((A → B))')).toBe('mindmap\n  root((A → B))');
});

test('recognizes lasso elements using the full page size and releases the cache', async () => {
  const stroke = {uuid: 'stroke', type: 0};
  const textBox = {uuid: 'text', type: 500};
  const picture = {uuid: 'picture', type: 200};
  mockHasPermission.mockResolvedValue(0);
  mockRequestPermission.mockResolvedValue(2);
  mockGetLassoElements.mockResolvedValue({success: true, result: [stroke, textBox, picture]});
  mockRecognizeElements.mockResolvedValue({success: true, result: 'flowchart LR\nA—>B'});

  await expect(recognizeLasso()).resolves.toBe('flowchart LR\nA-->B');
  expect(mockRequestPermission).toHaveBeenCalledWith('plugin.permission.FILE:READ');
  expect(mockGetPageSize).toHaveBeenCalledWith('/Note/a.note', 0);
  expect(mockRecognizeElements).toHaveBeenCalledWith([stroke, textBox], {width: 1404, height: 1872});
  expect(mockRecycleElement.mock.calls).toEqual([['stroke'], ['text'], ['picture']]);
});

test('does not access selection when read permission is denied', async () => {
  mockHasPermission.mockResolvedValue(0);
  mockRequestPermission.mockResolvedValue(0);
  await expect(recognizeLasso()).rejects.toThrow('Read permission');
  expect(mockGetLassoElements).not.toHaveBeenCalled();
});

test('reports recognition failures and releases selected elements', async () => {
  mockGetLassoElements.mockResolvedValue({success: true, result: [{uuid: 'stroke', type: 0}]});
  mockRecognizeElements.mockResolvedValue({success: false, error: {message: 'OCR unavailable'}});
  await expect(recognizeLasso()).rejects.toThrow('OCR unavailable');
  expect(mockRecycleElement).toHaveBeenCalledWith('stroke');
});

test('reports unsupported or empty selections', async () => {
  mockGetLassoElements.mockResolvedValue({success: true, result: [{uuid: 'image', type: 200}]});
  await expect(recognizeLasso()).rejects.toThrow('Select handwriting or a text box');
  expect(mockRecycleElement).toHaveBeenCalledWith('image');
  expect(mockRecognizeElements).not.toHaveBeenCalled();
});
