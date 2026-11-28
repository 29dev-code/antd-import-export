import { ExportButton, exportRowsToFile, validateField } from "antd-import-export";
import type { FieldSchema, ValidateResult } from "antd-import-export";

export const button = ExportButton;
export const withFile = exportRowsToFile;
export const schemas: FieldSchema[] = [];
export const validation: ValidateResult = validateField("abc", {
  key: "name",
  title: "名称",
  type: "text",
  property: { required: false, max_length: 20 },
});
