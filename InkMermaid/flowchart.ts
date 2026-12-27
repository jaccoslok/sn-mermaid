export type FlowNode = {
  id: string;
  label: string;
  kind: 'process' | 'decision';
};

export type FlowEdge = {
  id: number;
  from: string;
  to: string;
  label: string;
};

function escapeLabel(label: string): string {
  const entities: Record<string, string> = {
    '#': '#35;',
    '&': '#38;',
    '"': '#quot;',
    '<': '#60;',
    '>': '#62;',
    '|': '#124;',
    ';': '#59;',
  };
  return label.trim().replace(/[\r\n]+/g, ' ').replace(/[#&"<>|;]/g, char => entities[char]);
}

export function buildFlowchart(nodes: FlowNode[], edges: FlowEdge[]): string {
  if (nodes.length === 0) {
    throw new Error('Add at least one node.');
  }
  const ids = new Set<string>();
  const lines = ['flowchart TD'];
  for (const node of nodes) {
    if (!/^[a-z][a-z0-9_]*$/.test(node.id) || ids.has(node.id)) {
      throw new Error('Invalid or duplicate node ID.');
    }
    if (!node.label.trim()) {
      throw new Error('Enter a label for every node.');
    }
    ids.add(node.id);
    const label = escapeLabel(node.label);
    lines.push(node.kind === 'decision'
      ? `  ${node.id}{"${label}"}`
      : `  ${node.id}["${label}"]`);
  }
  for (const edge of edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to)) {
      throw new Error('A connection references a missing node.');
    }
    const label = edge.label.trim() ? `|"${escapeLabel(edge.label)}"|` : '';
    lines.push(`  ${edge.from} -->${label} ${edge.to}`);
  }
  return `${lines.join('\n')}\n`;
}
