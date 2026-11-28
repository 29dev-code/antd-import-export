import { DownloadOutlined, ReloadOutlined } from "@ant-design/icons";
import { App as AntdApp, Button, Switch, Table } from "antd";
import type { TableColumnsType } from "antd";
import { ExportButton, ImportButton, exportRowsToFile } from "antd-import-export";
import type { ImportRowErrorBody } from "antd-import-export";
import { useRef, useState } from "react";
import type { Key } from "react";

import Section from "../components/Section";
import { fieldSchemas, seedSuppliers } from "../data/schema";
import type { Supplier } from "../data/schema";

const CATEGORY_LABEL: Record<string, string> = { RAW: "原料", PACK: "包材", SERVICE: "服务" };
const SETTLEMENT_LABEL: Record<string, string> = { MONTHLY: "月结", CASH: "现结", PREPAID: "预付" };

function delay(milliseconds: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function formatMoney(value: string) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toLocaleString("zh-CN", { minimumFractionDigits: 2 }) : value;
}

export default function Demo() {
  const { message } = AntdApp.useApp();
  const [suppliers, setSuppliers] = useState<Supplier[]>(seedSuppliers);
  const [selectedKeys, setSelectedKeys] = useState<Key[]>([]);
  const [exporting, setExporting] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const simulateRef = useRef(false);

  const selectedRows = suppliers.filter((supplier) => selectedKeys.includes(supplier.id));

  const toggleSimulate = (checked: boolean) => {
    simulateRef.current = checked;
    setSimulateFailure(checked);
  };

  /** 一批已校验 payload: 空对象成功, name 为字段错误, message 为整行错误 */
  const importRows = async (rows: Record<string, unknown>[]): Promise<ImportRowErrorBody[]> => {
    await delay(320);

    if (simulateRef.current) {
      simulateRef.current = false;
      setSimulateFailure(false);
      const error = new Error("模拟异常：上游服务暂时不可用") as Error & { status: number; data: unknown };
      error.status = 503;
      error.data = { detail: "模拟异常：上游服务暂时不可用，点「继续导入」可重试" };
      throw error;
    }

    const results: ImportRowErrorBody[] = rows.map((row) => {
      const name = String(row.name ?? "");
      if (name === "已存在的供应商") {
        return { name: ["名称已存在"] };
      }
      if (Number(row.credit ?? 0) > 500000) {
        return { message: "月结额度超过 50 万审批上限" };
      }
      return {};
    });

    const created = rows.flatMap<Supplier>((row, index) => {
      if (Object.keys(results[index]).length > 0) {
        return [];
      }
      return [
        {
          id: Date.now() + index,
          number: String(row.number ?? ""),
          name: String(row.name ?? ""),
          category: String(row.category ?? "RAW"),
          settlement: Array.isArray(row.settlement) ? row.settlement.map(String) : ["MONTHLY"],
          active: typeof row.active === "boolean" ? row.active : true,
          signed_on: typeof row.signed_on === "string" ? row.signed_on : null,
          cutoff: typeof row.cutoff === "string" ? row.cutoff : null,
          credit: typeof row.credit === "string" ? row.credit : String(row.credit ?? "0.00"),
          contacts: Array.isArray(row.contacts) ? row.contacts.map(String) : [],
          updated_at: null,
        },
      ];
    });

    if (created.length > 0) {
      setSuppliers((previous) => [...created, ...previous]);
    }
    return results;
  };

  /** 游标分页: 每页 20 条, 按 id 升序, 与后端 {count, results} 约定一致 */
  const exportRows = async (params: Record<string, unknown>) => {
    await delay(140);
    const cursor = typeof params.cursor_id === "number" ? params.cursor_id : undefined;
    const ordered = [...suppliers].sort((left, right) => left.id - right.id);
    const page = ordered.filter((supplier) => cursor === undefined || supplier.id > cursor).slice(0, 20);
    return { count: ordered.length, results: page };
  };

  const handleBatchExport = async () => {
    setExporting(true);
    try {
      await exportRowsToFile({ title: "供应商", fieldSchemas, rows: selectedRows });
      message.success(`已导出勾选的 ${selectedRows.length} 条`);
    } catch (error) {
      message.error(error instanceof Error ? error.message : "导出失败");
    } finally {
      setExporting(false);
    }
  };

  const resetDemo = async () => {
    await delay(120);
    setSuppliers(seedSuppliers);
    setSelectedKeys([]);
    toggleSimulate(false);
    message.info("示例数据已重置");
  };

  const columns: TableColumnsType<Supplier> = [
    {
      title: "编号",
      dataIndex: "number",
      width: 108,
      responsive: ["md"],
      render: (value: string) => <span className="demo-money">{value}</span>,
    },
    {
      title: "名称",
      dataIndex: "name",
      width: 190,
      render: (value: string) =>
        value === "已存在的供应商" ? (
          <span>
            {value}
            <span className="demo-name-flag">已存在</span>
          </span>
        ) : (
          value
        ),
    },
    {
      title: "类别",
      dataIndex: "category",
      width: 84,
      responsive: ["sm"],
      render: (value: string) => CATEGORY_LABEL[value] ?? value,
    },
    {
      title: "结算",
      dataIndex: "settlement",
      width: 136,
      responsive: ["lg"],
      render: (value: string[]) => (value ?? []).map((item) => SETTLEMENT_LABEL[item] ?? item).join(" · "),
    },
    {
      title: "启用",
      dataIndex: "active",
      width: 78,
      responsive: ["md"],
      render: (value: boolean) =>
        value ? <span className="demo-tag demo-tag--ok">启用</span> : <span className="demo-muted">停用</span>,
    },
    {
      title: "月结额度",
      dataIndex: "credit",
      width: 122,
      align: "right",
      render: (value: string) => <span className="demo-money">{formatMoney(value)}</span>,
    },
    {
      title: "最近对账",
      dataIndex: "updated_at",
      width: 142,
      responsive: ["lg"],
      render: (value: string | null) => <span className="demo-money">{value ?? "—"}</span>,
    },
  ];

  return (
    <Section
      id="demo"
      index="04"
      eyebrow="Live Demo"
      title="跑一遍最快"
      lede="真实组件 + 内存数据，所有操作只影响当前页面，刷新即恢复。"
    >
      <div className="demo-shell">
        <div className="demo-head">
          <div>
            <h3 className="demo-title">供应商档案</h3>
            <p className="demo-desc">10 列覆盖 9 种类型，「最近对账」是 importable: false 的导出专用列。</p>
          </div>
          <div className="demo-stats">
            <div>
              <div className="demo-stat-value">{suppliers.length}</div>
              <div className="demo-stat-label">总条数</div>
            </div>
            <div>
              <div className="demo-stat-value">{selectedKeys.length}</div>
              <div className="demo-stat-label">已勾选</div>
            </div>
            <div>
              <div className="demo-stat-value">10</div>
              <div className="demo-stat-label">字段 / 9 可导入</div>
            </div>
          </div>
        </div>

        <div className="demo-toolbar">
          <div className="demo-toolbar-group">
            <div className="demo-import">
              <ImportButton title="供应商" fieldSchemas={fieldSchemas} importRows={importRows} />
            </div>
            <ExportButton title="供应商" fieldSchemas={fieldSchemas} exportRows={exportRows} />
            <Button
              icon={<DownloadOutlined />}
              loading={exporting}
              disabled={selectedRows.length === 0}
              onClick={handleBatchExport}
            >
              导出勾选
            </Button>
          </div>
          <div className="demo-toolbar-group">
            <label className="demo-switch">
              <Switch size="small" checked={simulateFailure} onChange={toggleSimulate} />
              下次提交模拟接口异常
            </label>
            <Button type="text" size="small" icon={<ReloadOutlined />} onClick={resetDemo}>
              重置数据
            </Button>
          </div>
        </div>

        <div className="demo-body demo-table">
          <Table<Supplier>
            size="small"
            rowKey="id"
            dataSource={suppliers}
            columns={columns}
            rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
            pagination={{ pageSize: 5, showSizeChanger: false, size: "small" }}
          />
        </div>

        <div className="demo-tries">
          <span className="demo-tries-label">试试</span>
          <span>
            <b>字段错误</b>：名称填「已存在的供应商」
          </span>
          <span>
            <b>整行错误</b>：月结额度填 600000
          </span>
          <span>
            <b>模拟异常</b>：打开右上开关后提交
          </span>
        </div>
      </div>
    </Section>
  );
}
