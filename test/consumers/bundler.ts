import { ImportButton, exportRowsToFile } from "antd-import-export";
import type { ExportButtonProps } from "antd-import-export";

export const button = ImportButton;
export const toFile = exportRowsToFile;
export const props: Partial<ExportButtonProps> = {};
