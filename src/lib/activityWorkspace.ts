import type { ActivityClassification } from './types';

export const softwareNames:Record<string,string>={codex:'Codex',claude:'Claude Code',antigravity:'Antigravity',gemini:'Gemini CLI',cursor:'Cursor',harness:'DeepSeek Harness',zcode:'ZCode',kimi:'Kimi Code',qoder:'Qoder',trae:'Trae',workbuddy:'WorkBuddy',codebuddy:'CodeBuddy'};
export const launcherNames:Record<string,string>={direct:'直接使用',multica:'Multica',unknown:'历史未标记'};
export const accessNames:Record<string,string>={builtin:'平台内置',api:'自带 API',unknown:'未标记接入'};
export const environmentNames:Record<string,string>={local:'本机',ssh:'SSH',wsl:'WSL',mounted:'虚拟机 / 挂载目录',imported:'同步的运行环境'};
export const routeNames: Record<string, string> = {
  'trae-api': 'Trae 自定义 / 第三方 API',
  'workbuddy-api': 'WorkBuddy 自定义 / 第三方 API',
  'trae-unknown': 'Trae 接入未知',
  'workbuddy-unknown': 'WorkBuddy 接入未知',
};
export const vendorNames:Record<string,string>={...routeNames,mimo:'小米 MiMo',custom:'OpenAI',anthropic:'Anthropic',google:'Google',deepseek:'DeepSeek',moonshot:'Kimi',zhipu:'智谱 GLM',alibaba:'阿里 Qwen',xai:'xAI',minimax:'MiniMax',unknown:'未知厂商'};
const agentSoftware = ["codex","claude","antigravity","cursor","zcode","qoder","harness","trae","workbuddy"];
export function activityGroupName(key: string) {
  const [kind, id] = key.split("/");
  if (kind === "official") return vendorNames[id] ?? id;
  if (kind === "software") return id === "other" ? "其他软件" : softwareNames[id] ?? id;
  return key;
}

export type ActivityViewFilters = {
  classification: ActivityClassification;
  days: string;
  model: string;
  launcher: string;
  environment: string;
};
export const defaultActivityView: ActivityViewFilters = {
  classification: {group:"",software:""}, days:"0", model:"", launcher:"", environment:""
};
const key = "quota.activity.filters.v5";
const previousKeys = ["quota.activity.filters.v4","quota.activity.filters.v3","quota.activity.filters.v2"];
const safeText = (value: unknown, max = 640) => typeof value === "string" && value.length <= max ? value : "";

type SavedActivityView = Partial<Omit<ActivityViewFilters,"classification">> & {
  classification?: {group?:unknown; software?:unknown; route?:unknown};
  software?: unknown;
  vendor?: unknown;
};

function readFilters(storageKey: string): SavedActivityView | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : undefined;
  } catch {
    return undefined;
  }
}

export function loadActivityFilters(): ActivityViewFilters {
  const saved = readFilters(key) ?? previousKeys.map(readFilters).find(Boolean);
  if (!saved) return defaultActivityView;
  const group = safeText(saved.classification?.group,100);
  const route = safeText(saved.classification?.route,100);
  const software = safeText(saved.classification?.software || saved.software,100)
    || /^(?:software|proxy|platform|custom|unknown)\/([^/]+)$/.exec(route || group)?.[1]
    || (agentSoftware.includes(group) ? group : "");
  const vendor = safeText(saved.vendor,100);
  const officialVendor = vendor !== "unknown" && Object.keys(vendorNames).includes(vendor) && !Object.keys(routeNames).includes(vendor);
  return {
    classification: {
      group: group.startsWith("official/") ? group : officialVendor ? "official/" + vendor : "",
      software: software && !agentSoftware.includes(software) ? "other" : software,
    },
    days: saved.days && ["0","7","30","90","365"].includes(saved.days) ? saved.days : "0",
    model: typeof saved.model === "string" && saved.model.startsWith("activity:") ? safeText(saved.model,800) : "",
    launcher: saved.launcher === "multica" ? "multica" : "",
    environment: safeText(saved.environment,100),
  };
}

export function saveActivityFilters(value: ActivityViewFilters) {
  try { localStorage.setItem(key,JSON.stringify(value)); } catch {/* Preferences are optional. */}
}
