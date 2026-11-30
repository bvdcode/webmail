import { act, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Editor } from '@tiptap/core';
import { RichTextEditor } from '../rich-text-editor';

async function setup() {
  const editors: Editor[] = [];
  render(<RichTextEditor content="<p></p>" onChange={() => {}} onEditorReady={editor => editors.push(editor)} />);
  await waitFor(() => expect(editors).not.toHaveLength(0));
  return editors[0];
}

function press(editor: Editor, init: KeyboardEventInit) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  act(() => { editor.view.dom.dispatchEvent(event); });
  return event;
}

const readText = vi.fn<() => Promise<string>>();
const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

beforeEach(() => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
  readText.mockReset().mockResolvedValue('<strong>text</strong>\r\n\r\nSecond line');
  vi.stubGlobal('ClipboardEvent', class extends Event { clipboardData = null; });
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { readText } });
});

afterEach(() => {
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard);
  } else {
    Reflect.deleteProperty(navigator, 'clipboard');
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('composer plain-text paste', () => {
  it('pastes clipboard text on Cmd+Shift+V, keeping blank lines and never interpreting markup', async () => {
    const editor = await setup();
    const event = press(editor, { key: 'М', code: 'KeyV', metaKey: true, shiftKey: true });
    expect(event.defaultPrevented).toBe(true);
    await waitFor(() => expect(editor.getText()).toContain('Second line'));
    expect(readText).toHaveBeenCalledOnce();
    expect(editor.getHTML().replace(/ dir="auto"/g, '')).toBe('<p>&lt;strong&gt;text&lt;/strong&gt;</p><p></p><p>Second line</p>');
  });

  it('lets the browser handle Ctrl+Shift+V on Windows and Linux', async () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux x86_64');
    const editor = await setup();
    expect(press(editor, { code: 'KeyV', ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(readText).not.toHaveBeenCalled();

    const event = new Event('paste', { bubbles: true, cancelable: true });
    const payload: Record<string, string> = { 'text/plain': 'Plain text', 'text/html': '<strong>Bold</strong>' };
    Object.defineProperty(event, 'clipboardData', { value: { files: [], getData: (type: string) => payload[type] } });
    act(() => { editor.view.dom.dispatchEvent(event); });
    expect(editor.getText()).toBe('Plain text');
    expect(editor.getHTML()).not.toContain('<strong>');
  });

  it('does not intercept ordinary paste or the native Mac Paste and Match Style shortcut', async () => {
    const editor = await setup();
    expect(press(editor, { code: 'KeyV', metaKey: true }).defaultPrevented).toBe(false);
    expect(press(editor, { code: 'KeyV', metaKey: true, altKey: true, shiftKey: true }).defaultPrevented).toBe(false);
    expect(readText).not.toHaveBeenCalled();
  });
});
