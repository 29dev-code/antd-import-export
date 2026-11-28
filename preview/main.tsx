import { App as AntdApp, ConfigProvider } from "antd";
import zhCN from "antd/locale/zh_CN";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./styles.css";

const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif';

createRoot(document.getElementById("root")!).render(
  <ConfigProvider
    locale={zhCN}
    theme={{
      token: {
        colorPrimary: "#3b46e0",
        colorInfo: "#3b46e0",
        colorText: "#14161b",
        colorTextSecondary: "#5b606a",
        colorBorder: "rgba(20, 22, 27, 0.16)",
        borderRadius: 8,
        fontFamily: FONT_FAMILY,
        fontSize: 13,
      },
      components: {
        Table: {
          headerBg: "#f7f7f3",
          headerColor: "#71767f",
          rowHoverBg: "#f7f8ff",
        },
      },
    }}
  >
    <AntdApp>
      <App />
    </AntdApp>
  </ConfigProvider>
);
