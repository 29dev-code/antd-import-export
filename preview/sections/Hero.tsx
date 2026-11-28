import CodeBlock from "../components/CodeBlock";
import { INSTALL_CODE, INSTALL_NOTE } from "../data/snippets";

export default function Hero() {
  return (
    <header className="hero">
      <p className="hero-eyebrow">Ant Design · Excel</p>
      <h1 className="hero-title">写一份字段定义，导入导出就都有了。</h1>
      <p className="hero-lede">告诉组件 Excel 里有哪几列，模板、校验、预览、提交、导出都会自动生成。</p>
      <p className="hero-note">适合后台里成批维护的主数据；不适合只是把文件传到服务器。</p>

      <div className="hero-actions">
        <a className="btn btn--primary" href="#demo">
          打开在线示例
        </a>
        <a className="btn" href="#setup">
          开始接入
        </a>
      </div>

      <div className="hero-install">
        <CodeBlock code={INSTALL_CODE} title="npm" caption={INSTALL_NOTE} />
      </div>
    </header>
  );
}
