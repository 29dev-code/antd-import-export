import { DownloadOutlined } from "@ant-design/icons";
import { App as AntdApp, Button, Flex, Table, Tag, Typography } from "antd";
import { ExportButton, ImportButton, exportRowsToFile } from "antd-import-export";
import type { FieldSchema } from "antd-import-export";
import React, { useState } from "react";
import { createRoot } from "react-dom/client";

interface Supplier {
  id: number;
  number: string;
  name: string;
  contact: string;
}

const fieldSchemas: FieldSchema[] = [
  { key: "number", title: "编号", type: "text", property: { required: false, max_length: 20, default_value: null } },
  { key: "name", title: "名称", type: "text", property: { required: true, max_length: 60, default_value: null } },
  { key: "contact", title: "联系人", type: "text", property: { required: false, max_length: 20, default_value: null } },
];

const seedSuppliers: Supplier[] = Array.from({ length: 128 }, (_, index) => ({
  id: index + 1,
  number: `SUP-${String(index + 1).padStart(4, "0")}`,
  name: index === 0 ? "已存在的供应商" : `供应商 ${index + 1}`,
  contact: `联系人 ${index + 1}`,
}));

/** 模拟网络延迟 */
function delay(milliseconds: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function Demo() {
  const { message } = AntdApp.useApp();
  const [suppliers, setSuppliers] = useState<Supplier[]>(seedSuppliers);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [exporting, setExporting] = useState(false);
  const selectedRows = suppliers.filter((supplier) => selectedKeys.includes(supplier.id));

  /** 勾选行导出: 包只提供函数, 按钮和提示由页面自己控制 */
  const handleBatchExport = async () => {
    setExporting(true);
    try {
      await exportRowsToFile({ title: "供应商", fieldSchemas, rows: selectedRows });
      message.success(`已导出 ${selectedRows.length} 条`);
    } catch (error) {
      message.error(error instanceof Error ? error.message : "导出失败");
    } finally {
      setExporting(false);
    }
  };

  /** 游标分页: 每批 20 条, 按 id 升序返回, 与后端约定保持一致的 {count, results} */
  const fetchSupplierPage = async (params: Record<string, unknown>) => {
    await delay(120);
    const cursorId = typeof params.cursor_id === "number" ? params.cursor_id : undefined;
    const startIndex = cursorId === undefined ? 0 : suppliers.findIndex((supplier) => supplier.id === cursorId) + 1;
    return { count: suppliers.length, results: suppliers.slice(startIndex, startIndex + 20) };
  };

  /** 逐行返回结果: 空对象表示成功, 非空对象表示该行失败(key 在字段定义里回填字段错误, 否则按整行错误) */
  const importRows = async (rows: Record<string, unknown>[]) => {
    await delay(200);
    const results = rows.map((row) => {
      const name = String(row.name ?? "");
      if (!name) {
        return { name: ["不能为空"] };
      }
      if (name === "已存在的供应商") {
        return { detail: "名称已存在" };
      }
      return {};
    });

    const created = rows
      .filter((_, index) => Object.keys(results[index]).length === 0)
      .map<Supplier>((row, index) => ({
        id: Date.now() + index,
        number: String(row.number ?? ""),
        name: String(row.name ?? ""),
        contact: String(row.contact ?? ""),
      }));
    if (created.length > 0) {
      setSuppliers((previous) => [...created, ...previous]);
    }
    return results;
  };

  return (
    <main style={{ padding: 24, maxWidth: 1080, margin: "0 auto", fontFamily: "system-ui, sans-serif" }}>
      <Typography.Title level={2} style={{ marginTop: 0 }}>
        antd-import-export
      </Typography.Title>
      <Typography.Paragraph type="secondary">
        演示导入导出闭环：模板下载、文件解析、预览编辑、分批提交、行级错误回填、游标导出。输入「已存在的供应商」可以看到服务端行级错误。
      </Typography.Paragraph>

      <Flex justify="space-between" align="center" style={{ marginBottom: 12 }}>
        <Typography.Text>
          共 {suppliers.length} 条{selectedKeys.length > 0 ? `，已选 ${selectedKeys.length} 条` : ""}
        </Typography.Text>
        <Flex gap={8}>
          <ExportButton
            title="供应商"
            fieldSchemas={fieldSchemas}
            exportRows={fetchSupplierPage}
            afterExport={() => message.success("导出任务已结束")}
          />
          <Button
            icon={<DownloadOutlined />}
            loading={exporting}
            disabled={selectedRows.length === 0}
            onClick={handleBatchExport}
          >
            批量导出
          </Button>
          <ImportButton title="供应商" fieldSchemas={fieldSchemas} importRows={importRows} afterImport={() => undefined} />
        </Flex>
      </Flex>

      <Table<Supplier>
        size="small"
        rowKey="id"
        dataSource={suppliers.slice(0, 20)}
        pagination={false}
        rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
        columns={[
          { title: "编号", dataIndex: "number", width: 140 },
          {
            title: "名称",
            dataIndex: "name",
            render: (name: string) => (name === "已存在的供应商" ? <Tag color="orange">{name}</Tag> : name),
          },
          { title: "联系人", dataIndex: "contact" },
        ]}
      />
      <Typography.Paragraph type="secondary" style={{ marginTop: 12 }}>
        表格只展示前 20 条；导出走游标分页，会把全部 {suppliers.length} 条写进同一个文件。
      </Typography.Paragraph>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <AntdApp>
    <Demo />
  </AntdApp>
);
