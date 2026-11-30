import { Fragment, Slice, type ResolvedPos } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';

export function parsePlainEmailPaste(text: string, context: ResolvedPos): Slice {
  const { schema } = context.doc.type;
  const marks = context.marks();
  const paragraphs = text.split(/\r\n?|\n/).map(line =>
    schema.nodes.paragraph.create(null, line ? schema.text(line, marks) : null));
  return Slice.maxOpen(Fragment.fromArray(paragraphs));
}

export function handlePlainPasteKey(view: EditorView, event: KeyboardEvent): boolean {
  if (!/Mac|iPad/.test(navigator.platform) || !event.metaKey || !event.shiftKey || event.ctrlKey || event.altKey
    || (event.code !== 'KeyV' && event.key.toLowerCase() !== 'v') || !view.editable) {
    return false;
  }
  const clipboard = navigator.clipboard;
  if (!clipboard?.readText) {
    return false;
  }

  const initialState = view.state;
  event.preventDefault();
  void clipboard.readText().then(text => {
    if (text && !view.isDestroyed && view.state === initialState && view.editable) {
      view.pasteText(text);
    }
  }, () => {});
  return true;
}
