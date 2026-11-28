import { Flex, Typography } from "antd";
import React from "react";

const { Text } = Typography;

export interface ImportCheckMessages {
  /** 没有对上的必填列名 */
  missingTitles: string[];
  /** 文件级问题: 多个工作表、没有工作表、合并单元格、重复表头等 */
  headerMessages: string[];
}

/** 导入校验的明细内容, 使用普通正文样式, 不再叠加图标和强调色 */
const ImportCheckContent: React.FC<ImportCheckMessages> = ({ missingTitles, headerMessages }) => {
  return (
    <Flex vertical={true} gap={4}>
      {missingTitles.length > 0 ? <Text>{`缺少必填列: ${missingTitles.join(", ")}`}</Text> : null}
      {headerMessages.map((message, index) => (
        // 提示文案可能重复, 用下标做 key
        <Text key={index}>{message}</Text>
      ))}
    </Flex>
  );
};

export default ImportCheckContent;
