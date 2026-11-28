import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";

const TOKEN_PATTERN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:import|from|export|const|let|type|interface|return|async|await|if|else|new|true|false|null|undefined|void|default|function|throw)\b|\b\d+(?:\.\d+)?\b)/g;

/** 极简 TS 着色: 注释/字符串/关键字/数字, 只用于展示, 不做语法分析 */
function highlight(code: string): ReactNode[] {
  const pattern = new RegExp(TOKEN_PATTERN);
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match = pattern.exec(code);
  let key = 0;

  while (match) {
    if (match.index > lastIndex) {
      nodes.push(code.slice(lastIndex, match.index));
    }
    const text = match[0];
    let className = "tok-key";
    if (text.startsWith("//") || text.startsWith("/*")) {
      className = "tok-com";
    } else if (/^["'`]/.test(text)) {
      className = "tok-str";
    } else if (/^\d/.test(text)) {
      className = "tok-num";
    }
    nodes.push(
      <span className={className} key={key}>
        {text}
      </span>
    );
    key += 1;
    lastIndex = match.index + text.length;
    match = pattern.exec(code);
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex));
  }
  return nodes;
}

interface CodeBlockProps {
  code: string;
  title?: string;
  language?: string;
  caption?: string;
}

export default function CodeBlock({ code, title, language = "tsx", caption }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const trimmed = useMemo(() => code.replace(/^\n+|\n+$/g, ""), [code]);
  const nodes = useMemo(() => highlight(trimmed), [trimmed]);

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(trimmed);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <figure className="codeblock">
      <div className="codeblock-head">
        <span className="codeblock-title">
          <i className="codeblock-dots" aria-hidden="true" />
          {title ?? language}
        </span>
        <button type="button" className="codeblock-copy" onClick={handleCopy}>
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <pre>
        <code>{nodes}</code>
      </pre>
      {caption ? <figcaption className="codeblock-caption">{caption}</figcaption> : null}
    </figure>
  );
}
