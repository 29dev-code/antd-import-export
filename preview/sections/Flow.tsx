import Callout from "../components/Callout";
import Section from "../components/Section";

const IMPORT_STEPS = [
  ["选文件", "只收 .xlsx，单文件 ≤ 20MB"],
  ["文件级检查", "合并单元格、重复表头、缺列、公式未算先拦掉"],
  ["逐格校验", "每格走一次 validateField，得到 payload 或错误文案"],
  ["预览修正", "在弹窗里改到「已校验」，可筛选、可删行"],
  ["分批提交", "默认 20 行一批，内部并发 3，错误按行回填"],
];

const EXPORT_STEPS = [
  ["装好定义", "全量字段参与，列顺序 = 数组顺序"],
  ["拉第一页", "exportRows({}) 返回 { count, results }"],
  ["按游标翻页", "下一页传上一页最后一条 id，直到取完"],
  ["生成文件", "标题_年月日时分秒.xlsx，直接下载"],
];

const DATA_STATES = ["已校验", "校验失败"];
const TASK_STATES = ["待导入", "进行中", "已完成", "导入失败", "已取消"];

export default function Flow() {
  return (
    <Section id="flow" index="03" eyebrow="Flow" title="点一下，发生什么" lede="导入是五段流水线，导出只有一个游标循环。">
      <h3 className="sub-title">导入</h3>
      <ol className="flow-row">
        {IMPORT_STEPS.map(([title, text], index) => (
          <li key={title}>
            <span className="flow-no">{index + 1}</span>
            <b>{title}</b>
            <span>{text}</span>
          </li>
        ))}
      </ol>

      <h3 className="sub-title">导出</h3>
      <ol className="flow-row flow-row--4">
        {EXPORT_STEPS.map(([title, text], index) => (
          <li key={title}>
            <span className="flow-no">{index + 1}</span>
            <b>{title}</b>
            <span>{text}</span>
          </li>
        ))}
      </ol>

      <h3 className="sub-title">两套状态</h3>
      <div className="state-line">
        <span className="state-label">数据</span>
        {DATA_STATES.map((item) => (
          <span className="tag" key={item}>
            {item}
          </span>
        ))}
        <span className="state-sep" aria-hidden="true" />
        <span className="state-label">任务</span>
        {TASK_STATES.map((item) => (
          <span className="tag" key={item}>
            {item}
          </span>
        ))}
      </div>

      <Callout tone="warn">
        点「暂停」只是不再发新批次，在途那一批仍会跑完并回填结果；「取消」同理，只是不再追加。所以暂停后可能还会多出几行成功。
      </Callout>
    </Section>
  );
}
