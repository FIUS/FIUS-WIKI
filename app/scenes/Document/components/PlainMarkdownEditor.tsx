import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import styled from "styled-components";
import { s } from "@shared/styles";
import { metaDisplay } from "@shared/utils/keyboard";
import Button from "~/components/Button";
import Flex from "~/components/Flex";
import Text from "~/components/Text";

export interface PlainMarkdownEditorProps {
  /** Initial markdown content of the document. */
  initialValue: string;
  /** Whether a save operation is currently in progress. */
  isSaving?: boolean;
  /** Callback invoked with the updated markdown when saving. */
  onSave: (markdown: string) => Promise<void> | void;
  /** Callback invoked when the user cancels markdown editing. */
  onCancel: () => void;
}

/**
 * Plain-text Markdown editor for viewing and editing raw document Markdown.
 */
export function PlainMarkdownEditor({
  initialValue,
  isSaving = false,
  onSave,
  onCancel,
}: PlainMarkdownEditorProps) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initialValue);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    textarea.style.height = "auto";
    textarea.style.height = `${Math.max(textarea.scrollHeight, 400)}px`;
  }, []);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    adjustHeight();
    textarea.focus();
  }, [adjustHeight]);

  const handleChange = useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      setValue(event.target.value);
      adjustHeight();
    },
    [adjustHeight]
  );

  const handleSave = useCallback(() => {
    if (isSaving) {
      return;
    }

    void onSave(value);
  }, [isSaving, onSave, value]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        (event.key === "Enter" || event.key === "s")
      ) {
        event.preventDefault();
        handleSave();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
        return;
      }

      if (event.key === "Tab" && !event.shiftKey) {
        event.preventDefault();
        const textarea = event.currentTarget;
        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const nextValue = `${value.slice(0, start)}  ${value.slice(end)}`;
        setValue(nextValue);

        requestAnimationFrame(() => {
          textarea.selectionStart = start + 2;
          textarea.selectionEnd = start + 2;
        });
      }
    },
    [handleSave, onCancel, value]
  );

  return (
    <Container>
      <Toolbar align="center" justify="space-between" gap={8}>
        <Text type="tertiary" size="small">
          {t("Markdown")} · {metaDisplay}+Enter {t("to save")}
        </Text>
        <Flex gap={8}>
          <Button neutral onClick={onCancel} disabled={isSaving}>
            {t("Cancel")}
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? t("Saving…") : t("Save")}
          </Button>
        </Flex>
      </Toolbar>
      <MarkdownTextarea
        ref={textareaRef}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        aria-label={t("Markdown editor")}
        placeholder={t("Write Markdown…")}
        spellCheck={false}
      />
    </Container>
  );
}

const Container = styled.div`
  margin-top: 16px;
  margin-bottom: 30vh;
  border: 1px solid ${s("inputBorder")};
  border-radius: 6px;
  background: ${s("background")};
  overflow: hidden;

  &:focus-within {
    border-color: ${s("inputBorderFocused")};
  }
`;

const Toolbar = styled(Flex)`
  padding: 8px 12px;
  border-bottom: 1px solid ${s("divider")};
  background: ${s("backgroundSecondary")};
`;

const MarkdownTextarea = styled.textarea`
  display: block;
  width: 100%;
  min-height: 400px;
  padding: 16px;
  border: 0;
  outline: none;
  resize: vertical;
  background: transparent;
  color: ${s("text")};
  font-family: ${s("fontFamilyMono")};
  font-size: 14px;
  line-height: 1.6;
  tab-size: 2;
`;
