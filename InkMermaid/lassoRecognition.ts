import {PluginCommAPI, PluginFileAPI, PluginManager} from 'sn-plugin-lib';

const READ_PERMISSION = 'plugin.permission.FILE:READ';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function getResult(response: unknown, operation: string): unknown {
  if (!isRecord(response) || typeof response.success !== 'boolean') {
    throw new Error(`${operation}: invalid response from Supernote.`);
  }
  if (!response.success) {
    const error = isRecord(response.error) ? response.error : null;
    const message = error && typeof error.message === 'string' ? error.message : 'Unknown error';
    throw new Error(`${operation}: ${message}`);
  }
  return response.result;
}

export function normalizeMermaidText(text: string): string {
  const withHeader = text
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^([ \t\r\n]*)(flow[ \t]*chart|graph|sequence[ \t]*diagram|mind[ \t]*map)(?=[ \t\r\n]|$)/i,
      (match, prefix: string, type: string) => {
        const key = type.replace(/[ \t]/g, '').toLowerCase();
        return prefix + (key === 'sequencediagram' ? 'sequenceDiagram' : key);
      })
    .replace(/^([ \t\r\n]*(?:flowchart|graph)[ \t]+)(tb|bt|td|lr|rl)(?=[ \t\r\n]|$)/i,
      (match, prefix: string, direction: string) => prefix + direction.toUpperCase());

  const header = withHeader.trimStart().split(/[ \t\r\n]/, 1)[0];
  if (header === 'mindmap') {
    return withHeader;
  }
  const sequence = header === 'sequenceDiagram';
  const flowchart = header === 'flowchart' || header === 'graph';

  return withHeader.split('\n').map(line => {
    if (/^\s*%%/.test(line)) {
      return line;
    }
    let result = '';
    const stack: string[] = [];
    let quote = '';
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (quote) {
        result += char;
        if (char === '\\' && i + 1 < line.length) {
          result += line[++i];
        } else if (char === quote) {
          quote = '';
        }
        continue;
      }
      if (char === '"') {
        quote = char;
        result += char;
        continue;
      }
      if (stack.length > 0) {
        result += char;
        if (char === stack[stack.length - 1]) {
          stack.pop();
        } else if (char === '[' || char === '(' || char === '{') {
          stack.push(char === '[' ? ']' : char === '(' ? ')' : '}');
        }
        continue;
      }
      if (sequence && char === ':') {
        result += line.slice(i);
        break;
      }
      if (flowchart && char === '[' && /[A-Za-z0-9_-]+$/.test(result)) {
        const decision = line.slice(i).match(/^\[\s*decision\s*:\s*([^[\]\r\n]+?)\s*\]/i);
        if (decision) {
          result += `{${decision[1].trim()}}`;
          i += decision[0].length - 1;
          continue;
        }
      }
      if (char === '[' || char === '(' || char === '{' || char === '|') {
        stack.push(char === '[' ? ']' : char === '(' ? ')' : char === '{' ? '}' : '|');
        result += char;
        continue;
      }
      if (['\u2192', '\u21d2', '\u27f6', '\u27f9', '\u2794', '\u279c'].includes(char)) {
        result += sequence ? '->>' : '-->';
      } else if (
        (char === '-' || char === '\u2013' || char === '\u2014') &&
        line[i + 1] === '>' &&
        line[i + 2] !== '>' &&
        (i === 0 || !/[<\-=.]/.test(line[i - 1]))
      ) {
        result += sequence ? '->>' : '-->';
        i++;
      } else {
        result += char;
      }
    }
    return result;
  }).join('\n');
}

export async function recognizeLasso(): Promise<string> {
  const permission = await PluginManager.hasPermission(READ_PERMISSION);
  if (permission !== 1) {
    const choice = await PluginManager.requestPermission(READ_PERMISSION);
    if (choice !== 1 && choice !== 2) {
      throw new Error('Read permission is required to recognize the selection.');
    }
  }

  const selection = getResult(await PluginCommAPI.getLassoElements(), 'Read lasso selection');
  if (!Array.isArray(selection)) {
    throw new Error('Read lasso selection: invalid element list.');
  }

  try {
    const elements = selection.filter(
      (element: unknown): element is {uuid: string; type: number} =>
        isRecord(element) &&
        typeof element.uuid === 'string' &&
        element.uuid.length > 0 &&
        typeof element.type === 'number' &&
        [0, 500, 501, 502].includes(element.type),
    );
    if (elements.length === 0) {
      throw new Error('Select handwriting or a text box with the lasso first.');
    }

    const path = getResult(await PluginCommAPI.getCurrentFilePath(), 'Get current note');
    const page = getResult(await PluginCommAPI.getCurrentPageNum(), 'Get current page');
    if (typeof path !== 'string' || path.length === 0 || !Number.isInteger(page) || typeof page !== 'number' || page < 0) {
      throw new Error('Could not determine the current note and page.');
    }
    const size = getResult(await PluginFileAPI.getPageSize(path, page), 'Get page size');
    if (
      !isRecord(size) ||
      typeof size.width !== 'number' ||
      typeof size.height !== 'number' ||
      !Number.isFinite(size.width) ||
      !Number.isFinite(size.height) ||
      size.width <= 0 ||
      size.height <= 0
    ) {
      throw new Error('Get page size: invalid page dimensions.');
    }

    const text = getResult(
      await PluginCommAPI.recognizeElements(elements, {width: size.width, height: size.height}),
      'Recognize handwriting',
    );
    if (typeof text !== 'string' || !text.trim()) {
      throw new Error('No text was recognized. Try selecting clearer handwriting.');
    }
    return normalizeMermaidText(text);
  } finally {
    for (const element of selection) {
      if (isRecord(element) && typeof element.uuid === 'string' && element.uuid) {
        PluginCommAPI.recycleElement(element.uuid);
      }
    }
  }
}
