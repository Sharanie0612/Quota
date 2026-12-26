import { activityGroupName, routeNames } from "./activityWorkspace";

/** Model rows carry the usage channel after a unit separator that model names cannot contain. */
const separator = "\u001f";
const channelNames: Record<string, string> = { trae: "Trae 提供", api: "API 接入 Trae", unknown: "未鉴别", "workbuddy-api": "WorkBuddy 自定义 API", "workbuddy-unknown": "WorkBuddy 接入未知" };

/** Display name of a model row, without its channel suffix. */
export function classifiedModel(key: string) {
  if (!key.startsWith("activity:")) return undefined;
  const [group,name,extra] = key.slice(9).split(separator);
  return group && name !== undefined && extra === undefined ? {group,name} : undefined;
}

export function activityModelName(key: string) {
  return classifiedModel(key)?.name ?? key.replace(/^model:/,'').split(separator)[0];
}

/** Usage channel of a model row: "trae", "api" or "" when undetermined. */
export function activityModelChannel(key: string) { return key.split(separator)[1] ?? ""; }

/** Chinese label for a usage channel; "unknown" is the channel summary bucket. */
export function activityChannelName(channel: string) { return channelNames[channel] ?? ""; }

/** Classify for display only; the original ID is always passed to the backend. */
export function activityModelIdentity(key: string) {
  const raw = activityModelName(key).toLowerCase();
  const name = raw.split("/").pop() ?? raw;
  if (/^(gpt|o[134](?:-|$)|codex)/.test(name) || /^openai\//.test(raw)) return { provider: "custom", vendor: "OpenAI" };
  if (/^deepseek/.test(name)) return { provider: "deepseek", vendor: "DeepSeek" };
  if (/^glm/.test(name) || /^(zai|z-ai|zhipu)\//.test(raw)) return { provider: "zhipu", vendor: "智谱 GLM" };
  if (/^(kimi|moonshot)/.test(name)) return { provider: "moonshot", vendor: "Kimi" };
  if (/^mimo/.test(name) || /^xiaomi\//.test(raw)) return { provider: "mimo", vendor: "小米 MiMo" };
  if (/^claude/.test(name) || /^anthropic\//.test(raw)) return { provider: "anthropic", vendor: "Anthropic" };
  if (/^gemini/.test(name) || /^google\//.test(raw)) return { provider: "google", vendor: "Google" };
  if (/^grok/.test(name) || /^xai\//.test(raw)) return { provider: "xai", vendor: "xAI" };
  if (/^qwen/.test(name) || /^alibaba\//.test(raw)) return { provider: "alibaba", vendor: "Alibaba" };
  return { provider: "unknown", vendor: "其他 / 未识别" };
}

/** Preserve the access channel when two tools report the same model name. */
export function activityModelRoute(key: string) {
  const channel = activityModelChannel(key);
  if (channel === "api") return "trae-api";
  if (channel === "unknown") return "trae-unknown";
  return channel === "workbuddy-api" || channel === "workbuddy-unknown" ? channel : "";
}

export function activityModelFilter(key: string) {
  if (classifiedModel(key)) return key;
  return activityModelRoute(key) ? key : `model:${activityModelName(key)}`;
}

/** Readable label for the current model/channel/vendor filter value. */
export function activityFilterLabel(value: string) {
  if (!value) return "";
  const classified = classifiedModel(value);
  if (classified) {
    return (classified.name || "未知模型") + " · " + activityGroupName(classified.group);
  }
  if (value.startsWith("route:")) return routeNames[value.slice(6)] ?? value;
  const route = activityModelRoute(value);
  if (route) return activityModelName(value) + " · " + routeNames[route];
  if (value.startsWith("channel:")) return activityChannelName(value.slice(8)) || "Trae 用量通道";
  if (value.startsWith("vendor:")) return value === "vendor:trae" ? "Trae" : "供应商汇总";
  const channel = activityChannelName(activityModelChannel(value));
  return channel ? `${activityModelName(value)} · ${channel}` : activityModelName(value);
}
