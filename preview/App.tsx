import { useEffect, useState } from "react";

import Demo from "./sections/Demo";
import Faq from "./sections/Faq";
import Fields from "./sections/Fields";
import Flow from "./sections/Flow";
import Hero from "./sections/Hero";
import Setup from "./sections/Setup";

const NAV = [
  { id: "setup", title: "开始使用" },
  { id: "fields", title: "字段定义" },
  { id: "flow", title: "执行流程" },
  { id: "demo", title: "在线示例" },
  { id: "faq", title: "常见问题" },
];

const SECTION_IDS = NAV.map((item) => item.id);

export default function App() {
  const [active, setActive] = useState<string>("setup");

  useEffect(() => {
    let frame = 0;

    // 用滚动位置判定当前章节: 比 IntersectionObserver 更可控, 跳锚点时也能立即同步
    const update = () => {
      frame = 0;
      let current = SECTION_IDS[0];

      SECTION_IDS.forEach((id) => {
        const element = document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 140) {
          current = id;
        }
      });

      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        current = SECTION_IDS[SECTION_IDS.length - 1];
      }
      setActive(current);
    };

    const onScroll = () => {
      if (frame === 0) {
        frame = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  // 移动端目录横向滚动, 让当前章节始终可见
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".mobile-nav");
    const link = nav?.querySelector<HTMLElement>('a[aria-current="true"]');
    if (!nav || !link) {
      return;
    }
    const left = link.offsetLeft - nav.clientWidth / 2 + link.clientWidth / 2;
    nav.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active]);

  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="#top">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="18" height="18">
              <path d="M4 4h5.2v5.2H4zM10.8 4H16v5.2h-5.2zM4 10.8h5.2V16H4z" fill="currentColor" opacity="0.92" />
              <path d="M10.8 10.8H16V16h-5.2z" fill="currentColor" opacity="0.42" />
            </svg>
          </span>
          <span>
            <span className="brand-name">antd-import-export</span>
            <span className="brand-sub">Excel 导入导出</span>
          </span>
        </a>

        <nav className="nav" aria-label="页面目录">
          {NAV.map((item, index) => (
            <a href={`#${item.id}`} key={item.id} aria-current={active === item.id ? "true" : undefined}>
              <span className="nav-no">{String(index + 1).padStart(2, "0")}</span>
              <span>{item.title}</span>
            </a>
          ))}
        </nav>

        <div className="sidebar-foot">
          <a href="https://www.npmjs.com/package/antd-import-export" target="_blank" rel="noreferrer">
            npm
          </a>
          <a href="https://github.com/29dev-code/antd-import-export" target="_blank" rel="noreferrer">
            GitHub
          </a>
          <span>MIT</span>
        </div>
      </aside>

      <main className="main" id="top">
        <nav className="mobile-nav" aria-label="页面目录">
          {NAV.map((item) => (
            <a href={`#${item.id}`} key={item.id} aria-current={active === item.id ? "true" : undefined}>
              {item.title}
            </a>
          ))}
        </nav>

        <Hero />
        <Setup />
        <Fields />
        <Flow />
        <Demo />
        <Faq />
      </main>
    </div>
  );
}
