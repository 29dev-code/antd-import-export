import type { ReactNode } from "react";

interface SectionProps {
  id: string;
  index: string;
  eyebrow: string;
  title: string;
  lede?: ReactNode;
  children: ReactNode;
}

/** 章节容器: 序号 + 标题 + 导语, 不使用整行分隔线 */
export default function Section({ id, index, eyebrow, title, lede, children }: SectionProps) {
  return (
    <section className="section" id={id} aria-labelledby={`${id}-title`}>
      <header className="section-head">
        <div className="section-index">
          <span>{index}</span>
          <span className="section-eyebrow">{eyebrow}</span>
        </div>
        <h2 className="section-title" id={`${id}-title`}>
          {title}
        </h2>
        {lede ? <p className="section-lede">{lede}</p> : null}
      </header>
      {children}
    </section>
  );
}
