import type { AccountInput, AccountView, ProviderView } from "./types";

export function accountKind(provider: string) {
  const isMimo = provider === "mimo" || provider === "mimo-plan";
  const isChatgpt = provider === "custom";
  return { isMimo, isChatgpt, isSubscription: isChatgpt || provider === "mimo-plan" };
}

const asText = (value?: number | null) => value == null ? "" : String(value);
const asNumber = (text: string) => text.trim() === "" ? null : Number(text);
const credential = (text: string) => text.trim() || null;

export function createAccountDraft(provider: ProviderView | undefined, initial: AccountView | null,
  defaultThreshold: number, mode?: "manual") {
  const providerId = initial?.provider ?? provider?.id ?? "deepseek";
  const { isChatgpt, isSubscription } = accountKind(providerId);
  const existingMode = isChatgpt && initial?.balanceMode === "auto" ? "codex" : initial?.balanceMode;
  const defaultUnit = isSubscription ? "%" : "CNY";
  return {
    providerId,
    label: initial?.label ?? "",
    note: initial?.note ?? "",
    balanceMode: mode ?? existingMode ?? provider?.balanceModes[0]?.value ?? "auto",
    baseUrl: initial?.effectiveBaseUrl ?? "",
    rechargeUrl: initial?.effectiveRechargeUrl ?? "",
    threshold: String(initial?.lowBalanceThreshold ?? defaultThreshold),
    manual: asText(initial?.manualBalance),
    manualCurrency: initial?.manualBalance == null ? defaultUnit : initial.manualCurrency ?? "CNY",
    rechargeTotal: asText(initial?.manualRechargeTotal),
    rechargeCurrency: initial?.manualRechargeCurrency ?? initial?.status.balance?.currency ?? "CNY",
    quotaTotal: asText(initial?.quotaTotal),
    customUrl: initial?.customUrl ?? "",
    customHeaders: initial?.customHeaders ?? "",
    customJsonPath: initial?.customJsonPath ?? "",
    customCurrency: initial?.customCurrency ?? "CNY",
    customMethod: initial?.customMethod ?? "GET",
    customBody: initial?.customBody ?? "",
    apiKey: "", adminKey: "", accessKeyId: "", accessKeySecret: "", consoleCookie: "",
  };
}

export type AccountDraft = ReturnType<typeof createAccountDraft>;

export function switchAccountProvider(draft: AccountDraft, next: ProviderView, defaultThreshold: number): AccountDraft {
  // Do not carry any provider-specific fields, including hidden credentials, into a new connection.
  return {
    ...createAccountDraft(next, null, defaultThreshold),
    label: draft.label, baseUrl: next.defaultBaseUrl, rechargeUrl: next.rechargeUrl,
  };
}

export function customRequest(draft: AccountDraft) {
  return {
    customUrl: draft.customUrl.trim(),
    customHeaders: draft.customHeaders.trim(),
    customJsonPath: draft.customJsonPath.trim(),
    customCurrency: draft.customCurrency,
    customMethod: draft.customMethod,
    customBody: draft.customBody.trim(),
  };
}

export function accountInput(draft: AccountDraft, provider: ProviderView,
  initial: AccountView | null, connectionId: string | null): AccountInput {
  const { providerId, balanceMode, manualCurrency } = draft;
  const threshold = Number(draft.threshold);
  const manual = asNumber(draft.manual);
  const recharge = asNumber(draft.rechargeTotal);
  const budget = asNumber(draft.quotaTotal);
  if (providerId !== provider.id || (initial && initial.provider !== providerId)) throw Error("请选择正确的平台");
  if (!Number.isFinite(threshold) || threshold < 0) throw Error("提醒阈值须为有限非负数");
  if (recharge != null && (!Number.isFinite(recharge) || recharge < 0)) throw Error("累计充值须为非负金额");
  if (budget != null && (!Number.isFinite(budget) || budget < 0)) throw Error("预算总额须为非负金额");
  if (manual != null && !Number.isFinite(manual)) throw Error("手动余额须为有限数值");
  if (manualCurrency === "%" && manual != null && (manual < 0 || manual > 100)) throw Error("剩余百分比须在 0–100 之间");
  if (provider.custom && !draft.baseUrl.trim()) throw Error("自定义供应商必须填写 Base URL");
  if (balanceMode === "aliyun" && !initial?.hasAccessKey && !(draft.accessKeyId.trim() && draft.accessKeySecret.trim())) {
    throw Error("选择「阿里云账单」需要同时填写 AccessKey ID 与 Secret");
  }
  if (balanceMode === "console" && !initial?.hasConsoleCookie && !draft.consoleCookie.trim() && !connectionId) {
    throw Error("请先连接小米账户");
  }
  if (accountKind(providerId).isChatgpt && balanceMode !== "manual" && !initial && !connectionId) {
    throw Error("请先连接 ChatGPT");
  }
  return {
    id: initial?.id ?? null, connectionId, provider: providerId,
    label: draft.label.trim() || provider.name, note: draft.note.trim(), balanceMode,
    baseUrl: draft.baseUrl.trim(), rechargeUrl: draft.rechargeUrl.trim(),
    lowBalanceThreshold: threshold, manualBalance: manual, manualCurrency,
    manualRechargeTotal: recharge, manualRechargeCurrency: draft.rechargeCurrency,
    manualSpendTotal: initial?.manualSpendTotal ?? null,
    manualSpendCurrency: initial?.manualSpendCurrency ?? "CNY",
    ...customRequest(draft), quotaTotal: budget,
    apiKey: credential(draft.apiKey), adminKey: credential(draft.adminKey),
    accessKeyId: credential(draft.accessKeyId), accessKeySecret: credential(draft.accessKeySecret),
    consoleCookie: credential(draft.consoleCookie),
  };
}
