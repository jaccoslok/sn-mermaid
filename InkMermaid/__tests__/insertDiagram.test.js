import RNFS from 'react-native-fs';
import {PluginCommAPI, PluginManager, PluginNoteAPI} from 'sn-plugin-lib';
import {insertDiagram} from '../insertDiagram';

jest.mock('react-native-fs', () => ({writeFile: jest.fn()}));
jest.mock('sn-plugin-lib', () => ({
  PluginCommAPI: {
    getCurrentFilePath: jest.fn(),
    getCurrentPageNum: jest.fn(),
  },
  PluginManager: {
    hasPermission: jest.fn(),
    requestPermission: jest.fn(),
    getPluginDirPath: jest.fn(),
  },
  PluginNoteAPI: {insertImage: jest.fn()},
}));

const ok = result => ({success: true, result});
const exportPng = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  PluginCommAPI.getCurrentFilePath.mockResolvedValue(ok('/Note/test.note'));
  PluginCommAPI.getCurrentPageNum.mockResolvedValue(ok(2));
  PluginManager.hasPermission.mockResolvedValue(1);
  PluginManager.getPluginDirPath.mockResolvedValue('/data/plugins/inkmermaid');
  RNFS.writeFile.mockResolvedValue();
  PluginNoteAPI.insertImage.mockResolvedValue(ok(true));
  exportPng.mockResolvedValue('data:image/png;base64,iVBORw==');
});

test('writes the exported image and inserts it on the unchanged note page', async () => {
  await insertDiagram(exportPng);
  expect(RNFS.writeFile).toHaveBeenCalledWith(
    expect.stringMatching(/^\/data\/plugins\/inkmermaid\/inkmermaid-\d+-\d+\.png$/),
    'iVBORw==',
    'base64',
  );
  expect(PluginNoteAPI.insertImage).toHaveBeenCalledWith(RNFS.writeFile.mock.calls[0][0]);
});

test('denied write permission prevents rendering and insertion', async () => {
  PluginManager.hasPermission.mockResolvedValue(0);
  PluginManager.requestPermission.mockResolvedValue(0);
  await expect(insertDiagram(exportPng)).rejects.toThrow('Write permission');
  expect(exportPng).not.toHaveBeenCalled();
  expect(PluginNoteAPI.insertImage).not.toHaveBeenCalled();
});

test('rejects invalid diagrams and malformed PNG responses without insertion', async () => {
  exportPng.mockRejectedValueOnce(new Error('Invalid Mermaid syntax'));
  await expect(insertDiagram(exportPng)).rejects.toThrow('Invalid Mermaid syntax');
  exportPng.mockResolvedValueOnce('not a PNG');
  await expect(insertDiagram(exportPng)).rejects.toThrow('valid PNG');
  expect(RNFS.writeFile).not.toHaveBeenCalled();
  expect(PluginNoteAPI.insertImage).not.toHaveBeenCalled();
});

test('does not insert if the active page changes during export', async () => {
  PluginCommAPI.getCurrentPageNum.mockResolvedValueOnce(ok(2)).mockResolvedValueOnce(ok(3));
  await expect(insertDiagram(exportPng)).rejects.toThrow('active note or page changed');
  expect(PluginNoteAPI.insertImage).not.toHaveBeenCalled();
});

test('rejects documents and reports insertion failures', async () => {
  PluginCommAPI.getCurrentFilePath.mockResolvedValueOnce(ok('/Document/test.pdf'));
  await expect(insertDiagram(exportPng)).rejects.toThrow('Documents are not supported');
  PluginNoteAPI.insertImage.mockResolvedValueOnce(ok(false));
  await expect(insertDiagram(exportPng)).rejects.toThrow('did not insert');
  PluginNoteAPI.insertImage.mockResolvedValueOnce({success: false, error: {message: 'Image unavailable'}});
  await expect(insertDiagram(exportPng)).rejects.toThrow('Image unavailable');
});
