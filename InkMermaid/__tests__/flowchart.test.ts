import {buildFlowchart} from '../flowchart';

test('builds a decision flowchart with labeled branches', () => {
  expect(buildFlowchart([
    {id: 'n1', label: 'Push', kind: 'process'},
    {id: 'n2', label: 'Tests Pass?', kind: 'decision'},
    {id: 'n3', label: 'Deploy', kind: 'process'},
    {id: 'n4', label: 'Fix', kind: 'process'},
  ], [
    {id: 1, from: 'n1', to: 'n2', label: ''},
    {id: 2, from: 'n2', to: 'n3', label: 'Yes'},
    {id: 3, from: 'n2', to: 'n4', label: 'No'},
  ])).toBe(
    'flowchart TD\n  n1["Push"]\n  n2{"Tests Pass?"}\n  n3["Deploy"]\n  n4["Fix"]\n' +
    '  n1 --> n2\n  n2 -->|"Yes"| n3\n  n2 -->|"No"| n4\n',
  );
});

test('escapes Mermaid syntax in labels without changing their meaning', () => {
  expect(buildFlowchart([
    {id: 'n1', label: 'A "quote" | #1; <ok> & done', kind: 'process'},
  ], [{id: 1, from: 'n1', to: 'n1', label: 'Yes | No'}])).toContain(
    'n1["A #quot;quote#quot; #124; #35;1#59; #60;ok#62; #38; done"]\n' +
    '  n1 -->|"Yes #124; No"| n1',
  );
});

test('rejects empty labels and connections to missing nodes', () => {
  expect(() => buildFlowchart([], [])).toThrow('Add at least one node');
  expect(() => buildFlowchart([{id: 'n1', label: ' ', kind: 'process'}], [])).toThrow('Enter a label');
  expect(() => buildFlowchart(
    [{id: 'n1', label: 'Start', kind: 'process'}],
    [{id: 1, from: 'n1', to: 'missing', label: ''}],
  )).toThrow('missing node');
});
