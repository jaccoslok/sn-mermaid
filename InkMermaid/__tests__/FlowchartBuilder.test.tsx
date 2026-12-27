import React from 'react';
import {Alert, TextInput} from 'react-native';
import TestRenderer, {act} from 'react-test-renderer';
import FlowchartBuilder from '../FlowchartBuilder';

test('creates nodes and a labeled connection and confirms before replacing editor text', async () => {
  const apply = jest.fn();
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  let renderer: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(<FlowchartBuilder visible onClose={jest.fn()} onApply={apply} />);
  });
  const press = async (label: string) => {
    await act(async () => {
      renderer!.root.findByProps({accessibilityLabel: label}).props.onPress();
    });
  };
  await press('Add process');
  await press('Add decision');
  await act(async () => {
    renderer!.root.findByProps({accessibilityLabel: 'n1 label'}).props.onChangeText('Push');
    renderer!.root.findByProps({accessibilityLabel: 'n2 label'}).props.onChangeText('Ready?');
  });
  await press('From n1');
  await press('To n2');
  await act(async () => {
    renderer!.root.findByProps({accessibilityLabel: 'New connection label'}).props.onChangeText('Yes');
  });
  await press('Add connection');
  expect(renderer!.root.findAllByType(TextInput).some(input => input.props.value === 'Yes')).toBe(true);
  await press('Use in editor');
  expect(apply).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[0][2];
  await act(async () => buttons?.find(button => button.text === 'Replace')?.onPress?.());
  expect(apply).toHaveBeenCalledWith(
    'flowchart TD\n  n1["Push"]\n  n2{"Ready?"}\n  n1 -->|"Yes"| n2\n',
  );
  await act(async () => renderer!.unmount());
  alert.mockRestore();
});
