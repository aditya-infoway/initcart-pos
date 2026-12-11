// src/components/common/RichTextEditor.tsx
import React, { useEffect, useRef, useState } from "react";
import { FaBold, FaItalic, FaUnderline, FaListUl, FaListOl, FaEraser } from "react-icons/fa";
import { sanitizeRichText, hasRichTextContent } from "../../utils/sanitizeRichText";

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: number;
  disabled?: boolean;
}

const TOOLS: { cmd: string; icon: React.ReactNode; title: string }[] = [
  { cmd: "bold", icon: <FaBold size={12} />, title: "Bold" },
  { cmd: "italic", icon: <FaItalic size={12} />, title: "Italic" },
  { cmd: "underline", icon: <FaUnderline size={12} />, title: "Underline" },
  { cmd: "insertUnorderedList", icon: <FaListUl size={12} />, title: "Bullet list" },
  { cmd: "insertOrderedList", icon: <FaListOl size={12} />, title: "Numbered list" },
  { cmd: "removeFormat", icon: <FaEraser size={12} />, title: "Clear formatting" },
];

const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = "Type here...",
  minHeight = 140,
  disabled = false,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const lastEmitted = useRef<string>("");
  const [empty, setEmpty] = useState(!hasRichTextContent(value));

  // Bahar se value badle (jaise API se aayi) to editor me daalo; typing ke time cursor na hile
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if ((value || "") !== lastEmitted.current) {
      el.innerHTML = sanitizeRichText(value || "");
      lastEmitted.current = value || "";
    }
    setEmpty(!hasRichTextContent(value));
  }, [value]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const raw = el.innerHTML;
    const has = hasRichTextContent(raw);
    const clean = has ? sanitizeRichText(raw) : "";
    lastEmitted.current = clean;
    setEmpty(!has);
    onChange(clean);
  };

  const run = (cmd: string) => {
    if (disabled) return;
    ref.current?.focus();
    document.execCommand(cmd, false);
    emit();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    document.execCommand("insertText", false, text);
  };

  return (
    <div className={`border border-gray-300 rounded-lg bg-white overflow-hidden ${disabled ? "opacity-60" : ""}`}>
      <style>{`
        .rte-area ul { list-style: disc; margin: 4px 0 4px 20px; padding: 0; }
        .rte-area ol { list-style: decimal; margin: 4px 0 4px 20px; padding: 0; }
        .rte-area p, .rte-area div { margin: 0; }
      `}</style>

      <div className="flex items-center gap-1 px-2 py-1.5 bg-gray-50 border-b border-gray-200">
        {TOOLS.map((t) => (
          <button
            key={t.cmd}
            type="button"
            title={t.title}
            disabled={disabled}
            onMouseDown={(e) => {
              e.preventDefault(); // selection na toote
              run(t.cmd);
            }}
            className="w-8 h-8 flex items-center justify-center rounded text-gray-600 hover:bg-gray-200 disabled:cursor-not-allowed"
          >
            {t.icon}
          </button>
        ))}
      </div>

      <div className="relative">
        {empty && (
          <div className="absolute top-2 left-3 text-sm text-gray-400 pointer-events-none select-none">
            {placeholder}
          </div>
        )}
        <div
          ref={ref}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          onPaste={handlePaste}
          className="rte-area px-3 py-2 text-sm text-gray-800 focus:outline-none"
          style={{ minHeight }}
        />
      </div>
    </div>
  );
};

export default RichTextEditor;