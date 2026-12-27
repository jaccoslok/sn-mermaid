import RNFS from 'react-native-fs';
import {PluginCommAPI, PluginManager, PluginNoteAPI} from 'sn-plugin-lib';
import {getResult} from './lassoRecognition';

const WRITE_PERMISSION = 'plugin.permission.FILE:WRITE';
let imageNumber = 0;

async function currentNote(): Promise<{path: string; page: number}> {
  const path = getResult(await PluginCommAPI.getCurrentFilePath(), 'Get current note');
  const page = getResult(await PluginCommAPI.getCurrentPageNum(), 'Get current page');
  if (typeof path !== 'string' || !/\.note$/i.test(path)) {
    throw new Error('Open a note page before inserting a diagram. Documents are not supported.');
  }
  if (typeof page !== 'number' || !Number.isInteger(page) || page < 0) {
    throw new Error('Could not determine the current note page.');
  }
  return {path, page};
}

export async function insertDiagram(exportPng: () => Promise<string>): Promise<void> {
  const original = await currentNote();
  if (await PluginManager.hasPermission(WRITE_PERMISSION) !== 1) {
    const choice = await PluginManager.requestPermission(WRITE_PERMISSION);
    if (choice !== 1 && choice !== 2) {
      throw new Error('Write permission is required to insert a diagram.');
    }
  }

  const dataUrl = await exportPng();
  const match = /^data:image\/png;base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match) {
    throw new Error('The preview did not produce a valid PNG.');
  }
  const directory = await PluginManager.getPluginDirPath();
  if (typeof directory !== 'string' || !directory.startsWith('/')) {
    throw new Error('Could not locate the plugin storage directory.');
  }
  const path = `${directory}/inkmermaid-${Date.now()}-${++imageNumber}.png`;
  await RNFS.writeFile(path, match[1], 'base64');

  const current = await currentNote();
  if (current.path !== original.path || current.page !== original.page) {
    throw new Error('The active note or page changed. Return to the original page and try again.');
  }
  const inserted = getResult(await PluginNoteAPI.insertImage(path), 'Insert diagram');
  if (inserted !== true) {
    throw new Error('Supernote did not insert the diagram.');
  }
}
