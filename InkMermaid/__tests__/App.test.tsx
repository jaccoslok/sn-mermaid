import React from 'react';
import {Alert, Pressable, Text, TextInput} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import App from '../App';

let mockButtonCallback: (id: number) => void;
const mockRecognizeLasso = jest.fn();
const mockInsertDiagram = jest.fn();

jest.mock('sn-plugin-lib', () => ({
  PluginManager: {closePluginView: jest.fn()},
}));
jest.mock('react-native-webview', () => ({WebView: 'WebView'}));
jest.mock('../android/app/src/main/assets/mermaid.html', () => '<html/>');
jest.mock('../buttonEvents', () => ({
  subscribeToButtons: (callback: (id: number) => void) => {
    mockButtonCallback = callback;
    return () => {};
  },
}));
jest.mock('../lassoRecognition', () => ({
  recognizeLasso: () => mockRecognizeLasso(),
}));
jest.mock('../insertDiagram', () => ({
  insertDiagram: (exportPng: () => Promise<string>) => mockInsertDiagram(exportPng),
}));

test('a lasso button press loads recognized text into the editor', async () => {
  mockRecognizeLasso.mockResolvedValue('flowchart LR\nA-->B');
  let renderer: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<App />);
  });
  await act(async () => {
    mockButtonCallback(200);
  });
  expect(renderer!.root.findByType(TextInput).props.value).toBe('flowchart LR\nA-->B');
  await act(async () => renderer!.unmount());
});

test('recognition errors leave existing editor text intact', async () => {
  mockRecognizeLasso.mockRejectedValue(new Error('Read permission denied'));
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  let renderer: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<App />);
  });
  const before = renderer!.root.findByType(TextInput).props.value;
  await act(async () => {
    mockButtonCallback(200);
  });
  expect(renderer!.root.findByType(TextInput).props.value).toBe(before);
  expect(renderer!.root.findAllByType(Text).some(node => node.props.children === 'Read permission denied')).toBe(true);
  await act(async () => renderer!.unmount());
  log.mockRestore();
});

test('exports the current editor text for insertion and ignores unrelated responses', async () => {
  const injectJavaScript = jest.fn();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  mockInsertDiagram.mockImplementation(async (exportPng: () => Promise<string>) => {
    expect(await exportPng()).toBe('data:image/png;base64,iVBORw==');
  });
  let renderer: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<App />, {
      createNodeMock: () => ({injectJavaScript}),
    });
  });
  const webView = renderer!.root.findByProps({javaScriptEnabled: true});
  await act(async () => webView.props.onLoad());
  await act(async () => renderer!.root.findByType(TextInput).props.onChangeText('flowchart LR\nA-->B'));
  const insertButton = renderer!.root.findAllByType(Pressable).find(button =>
    button.findAllByType(Text).some(text => text.props.children === 'Insert into note'),
  );
  await act(async () => { insertButton!.props.onPress(); });
  expect(injectJavaScript).toHaveBeenCalledWith(
    'exportDiagram("flowchart LR\\nA-->B", 1); true;',
  );
  await act(async () => {
    webView.props.onMessage({nativeEvent: {data: JSON.stringify({
      type: 'export', requestId: 99, dataUrl: 'wrong',
    })}});
  });
  expect(alert).not.toHaveBeenCalled();
  await act(async () => {
    webView.props.onMessage({nativeEvent: {data: JSON.stringify({
      type: 'export', requestId: 1, dataUrl: 'data:image/png;base64,iVBORw==',
    })}});
  });
  expect(alert).toHaveBeenCalledWith('Diagram inserted', expect.any(String));
  await act(async () => renderer!.unmount());
  alert.mockRestore();
});
