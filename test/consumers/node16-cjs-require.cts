import pkg = require("antd-import-export");

export const ImportButton = pkg.ImportButton;
export const validateField: typeof pkg.validateField = pkg.validateField;

const schemas: import("antd-import-export").FieldSchema[] = [];
export const fieldCount = schemas.length;
