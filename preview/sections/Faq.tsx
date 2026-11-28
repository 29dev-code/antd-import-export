import Section from "../components/Section";

const FAQ = [
  [
    "报 Cannot read properties of undefined",
    "页面外层没有 <App>",
    "用 antd 的 <App> 包住，组件靠 App.useApp() 取 message / modal",
  ],
  ["列全被判定为缺失", "title 和 Excel 表头不一致，或改过模板表头", "以 title 为准，别改表头文字"],
  ["提示文件含合并单元格", "模板被手工加工过，或复制粘贴带上了合并", "取消合并、补全每一行的列值"],
  ["日期整列校验失败", "写成了 2026/3/1、2026.3.1 这类格式", "统一成 YYYY-MM-DD"],
  ["单选框报「不是可选值」", "单元格填的是接口值 RAW，不是文案「原料」", "填 option_map 的 value"],
  ["每行都提示同一个字段错误", "importRows 返回的 key 不在字段定义里，被当成整行错误", "字段错误用 key，整行错误用 message"],
  ["导出重复或停不下来", "id 没有严格升序，或下一页与上一页重叠", "同页升序、下一页从 cursor_id 之后开始"],
  ["导出的文件只有表头", "results 里的行缺少数字 id", "每行补上数字 id"],
  [".xls 文件提示格式不支持", "只接受 .xlsx", "用 Excel 另存为 .xlsx"],
];

export default function Faq() {
  return (
    <Section id="faq" index="05" eyebrow="FAQ" title="出问题先看这里" lede="八条覆盖了绝大多数现场问题，按现象查。">
      <div className="table-wrap">
        <table className="faq-table">
          <thead>
            <tr>
              <th>现象</th>
              <th>原因</th>
              <th>处理</th>
            </tr>
          </thead>
          <tbody>
            {FAQ.map(([symptom, cause, fix]) => (
              <tr key={symptom}>
                <td data-label="现象">{symptom}</td>
                <td data-label="原因">{cause}</td>
                <td data-label="处理">{fix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="footnote">
        分不清是哪一层？先看错误是整份文件被拒（文件级，重新下载模板最省事），还是某几行有红字（行级，改单元格或看接口返回）。
      </p>
    </Section>
  );
}
