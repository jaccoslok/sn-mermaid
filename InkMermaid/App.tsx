/**
 * Simple Plugin
 *
 * @format
 */

import React from 'react';
import {
  StatusBar,
  StyleSheet,
  Text,
  View,
  Pressable,
  TextInput,
  Alert,
} from 'react-native';
import { PluginManager } from 'sn-plugin-lib';
import {WebView} from 'react-native-webview';
import type {WebViewMessageEvent} from 'react-native-webview';
import {subscribeToButtons} from './buttonEvents';
import {recognizeLasso} from './lassoRecognition';
import {insertDiagram} from './insertDiagram';
import FlowchartBuilder from './FlowchartBuilder';

const previewHtml: string = require('./android/app/src/main/assets/mermaid.html');

const FLOWCHART = `flowchart LR
  A[Start] --> B{Choice}
  B -->|Yes| C[Done]
  B -->|No| D[Review]
`;

const SEQUENCE = `sequenceDiagram
  participant U as User
  participant P as Pen
  participant M as Mermaid
  U->>P: Draw diagram
  P->>M: Recognize text
  M-->>U: Render preview
`;

const MINDMAP = `mindmap
  root((InkMermaid))
    OCR
    Mermaid
    Insert
`;

function App(): React.JSX.Element {
  const [code, setCode] = React.useState(FLOWCHART);
  const [loaded, setLoaded] = React.useState(false);
  const [webViewError, setWebViewError] = React.useState('');
  const [recognizing, setRecognizing] = React.useState(false);
  const [recognitionMessage, setRecognitionMessage] = React.useState('');
  const [builderOpen, setBuilderOpen] = React.useState(false);
  const [inserting, setInserting] = React.useState(false);
  const recognizingRef = React.useRef(false);
  const insertingRef = React.useRef(false);
  const mountedRef = React.useRef(false);
  const builderOpenRef = React.useRef(false);
  const webViewRef = React.useRef<WebView>(null);
  const exportId = React.useRef(0);
  const pendingExport = React.useRef<{
    id: number;
    timer: ReturnType<typeof setTimeout>;
    resolve: (dataUrl: string) => void;
    reject: (error: Error) => void;
  } | null>(null);

  const recognizeSelection = React.useCallback(async () => {
    if (builderOpenRef.current) {
      Alert.alert('Flowchart builder open', 'Close the builder before recognizing a lasso.');
      return;
    }
    if (recognizingRef.current || insertingRef.current) {
      return;
    }
    recognizingRef.current = true;
    setRecognizing(true);
    setRecognitionMessage('Recognizing selection...');
    try {
      const text = await recognizeLasso();
      if (mountedRef.current) {
        setCode(text);
        setRecognitionMessage('Review and correct the recognized text.');
      }
    } catch (error) {
      console.error('InkMermaid lasso recognition failed:', error);
      if (mountedRef.current) {
        setRecognitionMessage(
          error instanceof Error ? error.message : 'Lasso recognition failed.',
        );
      }
    } finally {
      recognizingRef.current = false;
      if (mountedRef.current) {
        setRecognizing(false);
      }
    }
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    const unsubscribe = subscribeToButtons(id => {
      if (id === 200) {
        recognizeSelection();
      }
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
      if (pendingExport.current) {
        clearTimeout(pendingExport.current.timer);
        pendingExport.current.reject(new Error('The preview was closed before export completed.'));
        pendingExport.current = null;
      }
    };
  }, [recognizeSelection]);

  const handleClose = () => {
    PluginManager.closePluginView();
  };

  const renderDiagram = React.useCallback(() => {
    webViewRef.current?.injectJavaScript(
      `renderDiagram(${JSON.stringify(code)}); true;`,
    );
  }, [code]);

  React.useEffect(() => {
    if (!loaded) {
      return;
    }
    const timer = setTimeout(renderDiagram, 300);
    return () => clearTimeout(timer);
  }, [loaded, renderDiagram]);

  const handleExportMessage = (event: WebViewMessageEvent) => {
    let message: unknown;
    try {
      message = JSON.parse(event.nativeEvent.data);
    } catch {
      return;
    }
    if (typeof message !== 'object' || message === null || !('type' in message) ||
        message.type !== 'export' || !('requestId' in message)) {
      return;
    }
    const pending = pendingExport.current;
    if (!pending || message.requestId !== pending.id) {
      return;
    }
    clearTimeout(pending.timer);
    pendingExport.current = null;
    if ('error' in message && typeof message.error === 'string') {
      pending.reject(new Error(`Could not render diagram: ${message.error}`));
    } else if ('dataUrl' in message && typeof message.dataUrl === 'string') {
      pending.resolve(message.dataUrl);
    } else {
      pending.reject(new Error('The preview returned an invalid image response.'));
    }
  };

  const handleInsert = async () => {
    if (insertingRef.current || recognizingRef.current) {
      return;
    }
    if (!loaded || !webViewRef.current) {
      Alert.alert('Cannot insert diagram', 'The preview is not ready.');
      return;
    }
    insertingRef.current = true;
    setInserting(true);
    try {
      await insertDiagram(() => new Promise<string>((resolve, reject) => {
        const id = ++exportId.current;
        const timer = setTimeout(() => {
          if (pendingExport.current?.id === id) {
            pendingExport.current = null;
            reject(new Error('Diagram export timed out.'));
          }
        }, 30000);
        pendingExport.current = {id, timer, resolve, reject};
        if (!webViewRef.current) {
          clearTimeout(timer);
          pendingExport.current = null;
          reject(new Error('The preview is not available.'));
          return;
        }
        try {
          webViewRef.current.injectJavaScript(
            `exportDiagram(${JSON.stringify(code)}, ${id}); true;`,
          );
        } catch (error) {
          clearTimeout(timer);
          pendingExport.current = null;
          reject(error instanceof Error ? error : new Error('Could not start diagram export.'));
        }
      }));
      if (mountedRef.current) {
        Alert.alert('Diagram inserted', 'Close the plugin to position and resize it on the note page.');
      }
    } catch (error) {
      console.error('InkMermaid insertion failed:', error);
      if (mountedRef.current) {
        Alert.alert('Cannot insert diagram', error instanceof Error ? error.message : 'Insertion failed.');
      }
    } finally {
      insertingRef.current = false;
      if (mountedRef.current) {
        setInserting(false);
      }
    }
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
      />
      <View style={styles.header}>
        <Text style={styles.title}>InkMermaid</Text>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            disabled={recognizing || inserting}
            style={styles.closeButton}
            onPress={() => {
              builderOpenRef.current = true;
              setBuilderOpen(true);
            }}>
            <Text style={styles.closeText}>Build flowchart</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={inserting}
            style={styles.closeButton}
            onPress={handleClose}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.templates}>
        {[
          ['Flowchart', FLOWCHART],
          ['Sequence', SEQUENCE],
          ['Mindmap', MINDMAP],
        ].map(([label, template]) => (
          <Pressable
            key={label}
            accessibilityRole="button"
            disabled={recognizing || inserting}
            style={styles.templateButton}
            onPress={() => setCode(template)}>
            <Text style={styles.templateText}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.workspace}>
        <View style={styles.editorPane}>
          <Text style={styles.sectionTitle}>Mermaid text</Text>
          <Text style={styles.recognitionMessage}>
            {'OCR decision: A[decision: Ready?]'}
          </Text>
          {recognitionMessage ? (
            <Text accessibilityLiveRegion="polite" style={styles.recognitionMessage}>
              {recognitionMessage}
            </Text>
          ) : null}
          <TextInput
            value={code}
            onChangeText={setCode}
            editable={!recognizing && !inserting}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.editor}
          />
          <View style={styles.editorActions}>
            <Pressable
              accessibilityRole="button"
              disabled={recognizing || inserting}
              style={styles.renderButton}
              onPress={recognizeSelection}>
              <Text style={styles.renderText}>
                {recognizing ? 'Recognizing...' : 'Recognize lasso'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={inserting}
              style={styles.renderButton}
              onPress={renderDiagram}>
              <Text style={styles.renderText}>Render</Text>
            </Pressable>
          </View>
          <FlowchartBuilder
            visible={builderOpen}
            onClose={() => {
              builderOpenRef.current = false;
              setBuilderOpen(false);
            }}
            onApply={newCode => {
              setCode(newCode);
              setRecognitionMessage('');
              builderOpenRef.current = false;
              setBuilderOpen(false);
            }}
          />
        </View>

        <View style={styles.previewPane}>
          <Text style={styles.sectionTitle}>Preview</Text>
          <View style={styles.preview}>
            <WebView
              ref={webViewRef}
              source={{html: previewHtml}}
              originWhitelist={['*']}
              javaScriptEnabled
              scrollEnabled={false}
              bounces={false}
              onMessage={handleExportMessage}
              onLoad={() => {
                setWebViewError('');
                setLoaded(true);
              }}
              onError={event => {
                setLoaded(false);
                setWebViewError(
                  event.nativeEvent.description ||
                    'The Mermaid preview could not load.',
                );
                if (pendingExport.current) {
                  clearTimeout(pendingExport.current.timer);
                  pendingExport.current.reject(new Error('The preview failed during diagram export.'));
                  pendingExport.current = null;
                }
              }}
              style={styles.webView}
            />
            {webViewError ? (
              <Text style={styles.webViewError}>{webViewError}</Text>
            ) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={recognizing || inserting || !loaded}
            style={[styles.renderButton, styles.insertButton]}
            onPress={handleInsert}>
            <Text style={styles.renderText}>
              {inserting ? 'Inserting...' : 'Insert into note'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    padding: 16,
  },
  header: {
    height: 76,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 2,
    borderBottomColor: '#000000',
    marginBottom: 12,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#000000',
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  closeButton: {
    minWidth: 140,
    minHeight: 56,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#FFFFFF',
  },
  closeText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#000000',
  },
  templates: {
    height: 68,
    flexDirection: 'row',
    gap: 10,
  },
  templateButton: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#000000',
  },
  templateText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  workspace: {
    flex: 1,
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
  },
  editorPane: {
    flex: 1,
  },
  previewPane: {
    flex: 1,
  },
  sectionTitle: {
    height: 36,
    fontSize: 18,
    fontWeight: '700',
    color: '#000000',
  },
  editor: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#000000',
    padding: 12,
    fontSize: 18,
    color: '#000000',
    backgroundColor: '#FFFFFF',
    textAlignVertical: 'top',
  },
  recognitionMessage: {
    color: '#000000',
    fontSize: 16,
    marginBottom: 8,
  },
  editorActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  renderButton: {
    flex: 1,
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#FFFFFF',
  },
  renderText: {
    fontSize: 20,
    fontWeight: '700',
    color: '#000000',
  },
  insertButton: {
    flex: 0,
    marginTop: 12,
  },
  preview: {
    flex: 1,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#FFFFFF',
  },
  webView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  webViewError: {
    position: 'absolute',
    left: 12,
    right: 12,
    top: 12,
    borderWidth: 2,
    borderColor: '#000000',
    backgroundColor: '#FFFFFF',
    color: '#000000',
    fontSize: 16,
    padding: 12,
  },
});

export default App;
