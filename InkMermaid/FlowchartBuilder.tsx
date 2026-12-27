import React from 'react';
import {Alert, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {buildFlowchart, type FlowEdge, type FlowNode} from './flowchart';

type Props = {
  visible: boolean;
  onClose: () => void;
  onApply: (code: string) => void;
};

function Button({label, onPress, selected = false, accessibilityLabel}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  accessibilityLabel?: string;
}): React.JSX.Element {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{selected}}
      onPress={onPress}
      style={[styles.button, selected && styles.selectedButton]}>
      <Text style={[styles.buttonText, selected && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

function FlowchartBuilder({visible, onClose, onApply}: Props): React.JSX.Element {
  const [nodes, setNodes] = React.useState<FlowNode[]>([]);
  const [edges, setEdges] = React.useState<FlowEdge[]>([]);
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [edgeLabel, setEdgeLabel] = React.useState('');
  const [error, setError] = React.useState('');
  const nextNode = React.useRef(1);
  const nextEdge = React.useRef(1);

  const addNode = (kind: FlowNode['kind']) => {
    const id = `n${nextNode.current++}`;
    setNodes(current => [...current, {id, label: '', kind}]);
    setError('');
  };

  const removeNode = (id: string) => {
    Alert.alert('Remove node?', 'Its connections will also be removed.', [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Remove', style: 'destructive', onPress: () => {
        setNodes(current => current.filter(node => node.id !== id));
        setEdges(current => current.filter(edge => edge.from !== id && edge.to !== id));
        setFrom(current => current === id ? '' : current);
        setTo(current => current === id ? '' : current);
      }},
    ]);
  };

  const connect = () => {
    if (!from || !to) {
      setError('Select a starting node and an ending node.');
      return;
    }
    setEdges(current => [...current, {id: nextEdge.current++, from, to, label: edgeLabel}]);
    setEdgeLabel('');
    setError('');
  };

  const apply = () => {
    try {
      const code = buildFlowchart(nodes, edges);
      setError('');
      Alert.alert('Replace editor text?', 'The current Mermaid text will be replaced.', [
        {text: 'Cancel', style: 'cancel'},
        {text: 'Replace', onPress: () => onApply(code)},
      ]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not build the flowchart.');
    }
  };

  return (
    <Modal visible={visible} animationType="none" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Build flowchart</Text>
          <Button label="Close" onPress={onClose} />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled">
          <Text style={styles.heading}>1. Add and name nodes</Text>
          <View style={styles.row}>
            <Button label="Add process" onPress={() => addNode('process')} />
            <Button label="Add decision" onPress={() => addNode('decision')} />
          </View>
          {nodes.map(node => (
            <View style={styles.node} key={node.id}>
              <Text style={styles.label}>{`${node.kind === 'decision' ? 'Decision' : 'Process'} ${node.id}`}</Text>
              <TextInput
                accessibilityLabel={`${node.id} label`}
                placeholder="Enter node label"
                placeholderTextColor="#000000"
                value={node.label}
                onChangeText={label => setNodes(current => current.map(item =>
                  item.id === node.id ? {...item, label} : item))}
                style={styles.input}
              />
              <View style={styles.row}>
                <Button
                  label={node.kind === 'decision' ? 'Change to process' : 'Change to decision'}
                  onPress={() => setNodes(current => current.map(item =>
                    item.id === node.id
                      ? {...item, kind: item.kind === 'process' ? 'decision' : 'process'}
                      : item))}
                />
                <Button label="Remove node" onPress={() => removeNode(node.id)} />
              </View>
            </View>
          ))}
          <Text style={styles.heading}>2. Connect nodes</Text>
          <Text style={styles.label}>From</Text>
          <View style={styles.row}>
            {nodes.map(node => (
              <Button key={node.id} label={`${node.id}: ${node.label.trim() || '(unnamed)'}`} accessibilityLabel={`From ${node.id}`} selected={from === node.id} onPress={() => setFrom(node.id)} />
            ))}
          </View>
          <Text style={styles.label}>To</Text>
          <View style={styles.row}>
            {nodes.map(node => (
              <Button key={node.id} label={`${node.id}: ${node.label.trim() || '(unnamed)'}`} accessibilityLabel={`To ${node.id}`} selected={to === node.id} onPress={() => setTo(node.id)} />
            ))}
          </View>
          <TextInput
            accessibilityLabel="New connection label"
            placeholder="Connection label (optional, e.g. Yes)"
            placeholderTextColor="#000000"
            value={edgeLabel}
            onChangeText={setEdgeLabel}
            style={styles.input}
          />
          <View style={styles.row}>
            <Button label="Add connection" onPress={connect} />
          </View>
          {edges.map(edge => (
            <View style={styles.node} key={edge.id}>
              <Text style={styles.label}>
                {`${nodes.find(node => node.id === edge.from)?.label || edge.from} -> ${nodes.find(node => node.id === edge.to)?.label || edge.to}`}
              </Text>
              <TextInput
                accessibilityLabel={`Connection ${edge.id} label`}
                placeholder="Connection label (optional)"
                placeholderTextColor="#000000"
                value={edge.label}
                onChangeText={label => setEdges(current => current.map(item =>
                  item.id === edge.id ? {...item, label} : item))}
                style={styles.input}
              />
              <View style={styles.row}>
                <Button label="Remove connection" onPress={() => {
                  Alert.alert('Remove connection?', '', [
                    {text: 'Cancel', style: 'cancel'},
                    {text: 'Remove', style: 'destructive', onPress: () => setEdges(current => current.filter(item => item.id !== edge.id))},
                  ]);
                }} />
              </View>
            </View>
          ))}
          {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
        </ScrollView>
        <View style={styles.footer}>
          <Button label="Use in editor" onPress={apply} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#FFFFFF', padding: 16},
  header: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 2, borderColor: '#000000', paddingBottom: 8},
  title: {fontSize: 28, fontWeight: '700', color: '#000000'},
  heading: {fontSize: 22, fontWeight: '700', color: '#000000', marginTop: 20, marginBottom: 8},
  label: {fontSize: 18, fontWeight: '600', color: '#000000', marginVertical: 8},
  row: {flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8},
  node: {borderWidth: 2, borderColor: '#000000', padding: 10, marginTop: 10},
  input: {borderWidth: 2, borderColor: '#000000', backgroundColor: '#FFFFFF', color: '#000000', fontSize: 20, minHeight: 56, paddingHorizontal: 10, marginBottom: 8},
  button: {minHeight: 56, minWidth: 110, paddingHorizontal: 14, paddingVertical: 8, borderWidth: 2, borderColor: '#000000', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center'},
  buttonText: {fontSize: 18, fontWeight: '700', color: '#000000', textAlign: 'center'},
  selectedButton: {backgroundColor: '#000000'},
  selectedText: {color: '#FFFFFF'},
  error: {fontSize: 18, color: '#000000', marginVertical: 12},
  footer: {borderTopWidth: 2, borderColor: '#000000', paddingTop: 8},
});

export default FlowchartBuilder;
