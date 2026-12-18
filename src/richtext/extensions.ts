import type { Extensions } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Placeholder from '@tiptap/extension-placeholder';
import { common, createLowlight } from 'lowlight';

export const lowlight = createLowlight(common);

export const PLACEHOLDER = 'Write something, or type # for a heading…';

/** Only http(s) and mailto links are ever rendered or accepted. */
export function isSafeHref(href: unknown): boolean {
  if (typeof href !== 'string') return false;
  // Browsers ignore control characters and whitespace inside the scheme, so strip them before testing.
  // eslint-disable-next-line no-control-regex
  const cleaned = href.replace(/[\u0000- \u007f-\u009f]+/g, '');
  return /^(https?:\/\/|mailto:)[^\s]/i.test(cleaned);
}

/**
 * The single extension list shared by the live editor and the static renderer, so both produce the
 * same schema (Tiptap v2 default node / mark names) and the same markup.
 */
export const extensions: Extensions = [
  StarterKit.configure({ codeBlock: false, heading: { levels: [1, 2, 3] } }),
  Underline,
  Link.configure({
    openOnClick: false,
    autolink: true,
    linkOnPaste: true,
    protocols: ['http', 'https', 'mailto'],
    defaultProtocol: 'https',
    isAllowedUri: (url) => isSafeHref(url),
  }),
  TextStyle,
  Color,
  TaskList,
  TaskItem.configure({ nested: true }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  CodeBlockLowlight.configure({ lowlight, defaultLanguage: 'plaintext' }),
  Placeholder.configure({ placeholder: PLACEHOLDER }),
];
