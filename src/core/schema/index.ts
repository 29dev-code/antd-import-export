/** 字段定义的公共部分 */
interface FieldSchemaBase {
  key: string;
  title: string;
  /** 是否参与导入(模板与解析): 导出固定用全部列, 标记为 false 的列只出现在导出里 */
  importable?: boolean;
}

export interface TextFieldSchema extends FieldSchemaBase {
  type: "text";
  property: {
    required: boolean;
    max_length: number;
    default_value?: string | null;
  };
}

export interface NumberFieldSchema extends FieldSchemaBase {
  type: "number";
  property: {
    required: boolean;
    precision: number;
    /** 总位数上限, 对应数据库 DecimalField.max_digits */
    max_digits?: number;
    min_value?: number;
    max_value?: number;
    /** 数字字段的接口值是精确十进制字符串, 默认值可以用 number 或同样的字符串 */
    default_value?: number | string | null;
  };
}

export interface BooleanFieldSchema extends FieldSchemaBase {
  type: "boolean";
  property: {
    required: boolean;
    true_label: string;
    false_label: string;
    default_value?: boolean | null;
  };
}

export interface DateFieldSchema extends FieldSchemaBase {
  type: "date";
  property: {
    required: boolean;
    default_value?: string | null;
  };
}

export interface TimeFieldSchema extends FieldSchemaBase {
  type: "time";
  property: {
    required: boolean;
    default_value?: string | null;
  };
}

export interface DateTimeFieldSchema extends FieldSchemaBase {
  type: "datetime";
  property: {
    required: boolean;
    default_value?: string | null;
  };
}

export interface ListFieldSchema extends FieldSchemaBase {
  type: "list";
  property: {
    required: boolean;
    list_max_length: number;
    text_max_length: number;
    /** 数组元素是对象时, 取该键的值拼成文本(导出展示用) */
    item_key?: string;
    default_value?: string[] | [];
  };
}

export interface SingleChoiceFieldSchema extends FieldSchemaBase {
  type: "single_choice";
  property: {
    required: boolean;
    /** key 是接口内部值(必须唯一), value 是 Excel/界面展示文案(也必须唯一) */
    option_map: Record<string, string>;
    default_value?: string | null;
  };
}

export interface MultipleChoiceFieldSchema extends FieldSchemaBase {
  type: "multiple_choice";
  property: {
    required: boolean;
    /** key 是接口内部值(必须唯一), value 是 Excel/界面展示文案(也必须唯一) */
    option_map: Record<string, string>;
    default_value?: string[] | [];
  };
}

export type FieldSchema =
  | TextFieldSchema
  | NumberFieldSchema
  | BooleanFieldSchema
  | DateFieldSchema
  | TimeFieldSchema
  | DateTimeFieldSchema
  | ListFieldSchema
  | SingleChoiceFieldSchema
  | MultipleChoiceFieldSchema;

/** 导入模板与解析用: 去掉只供导出的列 */
export function importableFields(fieldSchemas: FieldSchema[]): FieldSchema[] {
  return fieldSchemas.filter((field) => field.importable !== false);
}
