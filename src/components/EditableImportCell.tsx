import { Input, InputNumber, Select, theme } from "antd";
import React, { useState } from "react";

import type { ImportRow } from "../core/excel/importRow";
import type { FieldSchema } from "../core/schema";
import { joinMultiValues } from "../core/schema/multiValue";
import { optionLabels } from "../core/schema/optionMap";

interface EditableImportCellProps {
  field: FieldSchema;
  record: ImportRow;
  disabled: boolean;
  onChange: (value: unknown) => void;
  onSave: (value: unknown) => void;
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === "") {
    return "";
  }
  if (Array.isArray(value)) {
    return joinMultiValues(value);
  }
  return String(value);
}

const EditableImportCell: React.FC<EditableImportCellProps> = ({ field, record, disabled, onChange, onSave }) => {
  const { token } = theme.useToken();
  const [editing, setEditing] = useState(false);
  const [hovered, setHovered] = useState(false);
  const value = record.values[field.key];

  if (editing && !disabled) {
    if (field.type === "boolean") {
      return (
        <Select
          autoFocus={true}
          open={true}
          size="small"
          style={{ width: "100%" }}
          value={typeof value === "string" ? value : undefined}
          options={[
            { value: field.property.true_label, label: field.property.true_label },
            { value: field.property.false_label, label: field.property.false_label },
          ]}
          onChange={(nextValue) => {
            onChange(nextValue);
            onSave(nextValue);
            setEditing(false);
          }}
          onBlur={() => setEditing(false)}
        />
      );
    }

    if (field.type === "single_choice") {
      return (
        <Select
          autoFocus={true}
          open={true}
          size="small"
          style={{ width: "100%" }}
          value={typeof value === "string" ? value : undefined}
          options={optionLabels(field.property.option_map).map((label) => ({ value: label, label }))}
          onChange={(nextValue) => {
            onChange(nextValue);
            onSave(nextValue);
            setEditing(false);
          }}
          onBlur={() => setEditing(false)}
        />
      );
    }

    if (field.type === "multiple_choice") {
      return (
        <Select
          autoFocus={true}
          open={true}
          mode="multiple"
          size="small"
          style={{ width: "100%" }}
          value={Array.isArray(value) ? (value as string[]) : []}
          options={optionLabels(field.property.option_map).map((label) => ({ value: label, label }))}
          onChange={onChange}
          onBlur={() => {
            setEditing(false);
            onSave(value);
          }}
        />
      );
    }

    if (field.type === "number") {
      return (
        <InputNumber
          autoFocus={true}
          stringMode={true}
          size="small"
          style={{ width: "100%" }}
          value={typeof value === "number" || typeof value === "string" ? value : undefined}
          onChange={onChange}
          onBlur={() => {
            setEditing(false);
            onSave(value);
          }}
          onPressEnter={() => {
            setEditing(false);
            onSave(value);
          }}
        />
      );
    }

    return (
      <Input
        autoFocus={true}
        size="small"
        value={typeof value === "string" ? value : ""}
        placeholder={field.type === "list" ? "多个值用分号分隔(中英文均可)" : undefined}
        onChange={(event) => onChange(event.target.value)}
        onBlur={() => {
          setEditing(false);
          onSave(value);
        }}
        onPressEnter={() => {
          setEditing(false);
          onSave(value);
        }}
      />
    );
  }

  const text = displayValue(value);
  return (
    <div
      title={text || undefined}
      style={{
        height: 24,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        minWidth: 0,
        padding: "0 7px",
        lineHeight: "22px",
        whiteSpace: "nowrap",
        overflow: "hidden",
        border: `1px solid ${hovered && !disabled ? token.colorBorder : "transparent"}`,
        borderRadius: token.borderRadiusSM,
        cursor: disabled ? "default" : "text",
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => {
        if (!disabled) {
          setEditing(true);
        }
      }}
    >
      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</span>
    </div>
  );
};

export default EditableImportCell;
