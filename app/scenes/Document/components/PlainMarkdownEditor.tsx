import { debounce } from "es-toolkit/compat";
import { autorun } from "mobx";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { s } from "@shared/styles";
import type { Editor as TEditor } from "~/editor";

export interface PlainMarkdownEditorProps {
  /** Ref to the underlying ProseMirror editor instance. */
  editorRef: React.RefObject<TEditor | null>;
  /** Initial markdown content of the document. */
  initialValue: string;
  /** Callback invoked to persist changes in the background. */
  onAutoSave: () => void;
  /** Callback invoked when exiting markdown mode (e.g. Escape). */
  onExit: () => void;
}

const SYNC_DELAY_MS = 250;
const AUTOSAVE_DELAY_MS = 1500;

/**
 * Borderless plain-text Markdown editor with bidirectional auto-sync to the
 * underlying ProseMirror/Y.js editor for real-time collaboration and autosave.
 */
export function PlainMarkdownEditor({
  editorRef,
  initialValue,
  onAutoSave,
  onExit,
}: PlainMarkdownEditorProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialValue);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastSyncedMarkdownRef = useRef(initialValue);
  const hasPendingSyncRef = useRef(false);
  const latestValueRef = useRef(initialValue);

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    textarea.style.height = "auto";
    textarea.style.height = `${Math.max(textarea.scrollHeight, 400)}px`;
  }, []);

  const syncToEditor = useCallback(
    (markdown: string) => {
      const editor = editorRef.current;
      if (!editor) {
        hasPendingSyncRef.current = false;
        return;
      }

      if (markdown === lastSyncedMarkdownRef.current) {
        hasPendingSyncRef.current = false;
        return;
      }

      const { view, schema, parser } = editor;
      const parsedDoc =
        (markdown.trim() ? parser.parse(markdown) : null) ??
        schema.topNodeType.createAndFill();

      if (parsedDoc) {
        const tr = view.state.tr
          .replaceWith(0, view.state.doc.content.size, parsedDoc.content)
          .setMeta("markdownSync", true);
        view.dispatch(tr);
      }

      lastSyncedMarkdownRef.current = editor.value(true);
      hasPendingSyncRef.current = false;
    },
    [editorRef]
  );

  const syncToEditorRef = useRef(syncToEditor);
  useEffect(() => {
    syncToEditorRef.current = syncToEditor;
  }, [syncToEditor]);

  const onAutoSaveRef = useRef(onAutoSave);
  useEffect(() => {
    onAutoSaveRef.current = onAutoSave;
  }, [onAutoSave]);

  const debouncedAutoSave = useMemo(
    () =>
      debounce(() => {
        onAutoSaveRef.current();
      }, AUTOSAVE_DELAY_MS),
    []
  );

  const debouncedSync = useMemo(
    () =>
      debounce((markdown: string) => {
        syncToEditorRef.current(markdown);
        debouncedAutoSave();
      }, SYNC_DELAY_MS),
    [debouncedAutoSave]
  );

  // Subscribe to remote Y.js / external ProseMirror updates while in Markdown mode
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) {
      return;
    }

    return autorun(() => {
      // Read observableState so MobX tracks every ProseMirror transaction
      if (!editor.editorState) {
        return;
      }
      const serialized = editor.value(true);

      if (serialized === lastSyncedMarkdownRef.current) {
        return;
      }

      if (!hasPendingSyncRef.current) {
        lastSyncedMarkdownRef.current = serialized;
        latestValueRef.current = serialized;
        setValue(serialized);
      }
    });
  }, [editorRef]);

  useEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  useEffect(() => {
    textareaRef.current?.focus();

    return () => {
      debouncedSync.flush();
      debouncedAutoSave.flush();
    };
  }, [debouncedSync, debouncedAutoSave]);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      const nextValue = event.target.value;
      latestValueRef.current = nextValue;
      hasPendingSyncRef.current = true;
      setValue(nextValue);
      debouncedSync(nextValue);
    },
    [debouncedSync]
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if ((event.metaKey || event.ctrlKey) && event.key === "s") {
        event.preventDefault();
        debouncedSync.flush();
        debouncedAutoSave.flush();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        debouncedSync.flush();
        debouncedAutoSave.flush();
        onExit();
        return;
      }

      if (event.key === "Tab" && !event.shiftKey) {
        event.preventDefault();
        const textarea = event.currentTarget;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const nextValue = `${latestValueRef.current.slice(0, start)}  ${latestValueRef.current.slice(end)}`;

        latestValueRef.current = nextValue;
        hasPendingSyncRef.current = true;
        setValue(nextValue);
        debouncedSync(nextValue);

        requestAnimationFrame(() => {
          textarea.selectionStart = start + 2;
          textarea.selectionEnd = start + 2;
        });
      }
    },
    [debouncedSync, debouncedAutoSave, onExit]
  );

  return (
    <MarkdownTextarea
      ref={textareaRef}
      value={value}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      aria-label={t("Markdown editor")}
      placeholder={t("Write Markdown…")}
      spellCheck={false}
    />
  );
}

const MarkdownTextarea = styled.textarea`
  display: block;
  width: 100%;
  min-height: 400px;
  margin-top: 12px;
  padding: 0 0 30vh;
  border: 0;
  outline: none;
  resize: none;
  overflow: hidden;
  background: transparent;
  color: ${s("text")};
  font-family: ${s("fontFamilyMono")};
  font-size: 14px;
  line-height: 1.6;
  tab-size: 2;
`;
