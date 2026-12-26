import { IconChart, IconClock, IconGear, IconSpark, IconSpeed, IconWallet } from "../components/icons";

// Keep the native navigation IDs stable when moving a page between groups.
export const workspacePages = {
  accounts: { title: "账户总览", icon: IconWallet, wide: false, group: "main" },
  costs: { title: "用量与费用", icon: IconChart, wide: true, group: "main" },
  activity: { title: "Token 活动", icon: IconClock, wide: false, group: "main" },
  "ai-models": { title: "AI 模型", icon: IconSpark, wide: true, group: "tools" },
  "output-speed": { title: "输出速度", icon: IconSpeed, wide: true, group: "tools" },
  settings: { title: "设置", icon: IconGear, wide: false, group: "settings" },
} as const;

export type WorkspacePage = keyof typeof workspacePages;
const pageIds = Object.keys(workspacePages) as WorkspacePage[];
export const mainPages = pageIds.filter(id => workspacePages[id].group === "main");
export const toolPages = pageIds.filter(id => workspacePages[id].group === "tools");

export function isWorkspacePage(value: string): value is WorkspacePage {
  return Object.prototype.hasOwnProperty.call(workspacePages, value);
}
