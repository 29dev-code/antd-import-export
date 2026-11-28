import Callout from "../components/Callout";
import CodeBlock from "../components/CodeBlock";
import Section from "../components/Section";
import { EXPORT_ROWS_SHAPE, IMPORT_ROWS_SHAPE, MINIMAL_CODE } from "../data/snippets";

const STEPS = [
  {
    num: "01",
    title: "装依赖",
    text: "React ≥ 18.2、antd ≥ 6、@ant-design/icons ≥ 5 由宿主提供，库只装自己。",
  },
  {
    num: "02",
    title: "包一层 <App>",
    text: "组件用 App.useApp() 取 message 和 modal，缺了会在第一次报错时崩。",
  },
  {
    num: "03",
    title: "给两个回调",
    text: "importRows 提交一批数据，exportRows 按游标翻页。请求怎么写由你决定。",
  },
];

export default function Setup() {
  return (
    <Section id="setup" index="01" eyebrow="Setup" title="三步接上" lede="跑通只需要一个字段数组和两个异步函数。">
      <ol className="step-row">
        {STEPS.map((item) => (
          <li key={item.num}>
            <span className="step-num">{item.num}</span>
            <span className="step-title">{item.title}</span>
            <span className="step-text">{item.text}</span>
          </li>
        ))}
      </ol>

      <CodeBlock code={MINIMAL_CODE} title="App.tsx" />

      <div className="grid-2">
        <CodeBlock code={IMPORT_ROWS_SHAPE} title="importRows 约定" />
        <CodeBlock code={EXPORT_ROWS_SHAPE} title="exportRows 约定" />
      </div>

      <Callout tone="danger" title="最常见的接入错误">
        页面里只渲染了 <code>&lt;ImportButton /&gt;</code>，外层没有 <code>&lt;App&gt;</code>
        。按钮能点、文件能选，但一旦要提示（格式错误、超限、暂停）就报 <code>Cannot read properties of undefined</code>。
      </Callout>

      <Callout tone="warn" title="还有两条硬约束">
        只在浏览器端渲染，不支持 SSR / Next.js Server Component；只接受 <code>.xlsx</code>，表头就是 <code>title</code>
        ，不能重复也不能有合并单元格。
      </Callout>
    </Section>
  );
}
