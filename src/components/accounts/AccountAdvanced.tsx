import { accountKind, type AccountDraft } from "../../lib/accountDraft";
import type { AccountView, ProviderView } from "../../lib/types";
import { Field } from "../ui";
import { ApiKeyField, ManualBalance, type AccountFields } from "./AccountFields";
import { CustomBalanceFields } from "./CustomBalanceFields";

export function AccountAdvanced({ draft, field, provider, initial, changeMode, patch }: {
  draft: AccountDraft;
  field: AccountFields;
  provider?: ProviderView;
  initial: AccountView | null;
  changeMode: (mode: string) => void;
  patch: (fields: Partial<AccountDraft>) => void;
}) {
  const { isMimo, isChatgpt, isSubscription } = accountKind(draft.providerId);
  const manual = draft.balanceMode === "manual";
  const percent = (isChatgpt && !manual) || (isSubscription && draft.manualCurrency === "%");
  return <details className="advanced">
    <summary>
      <span className="advanced-title">高级设置</span>
      <span className="advanced-hint">可选</span>
    </summary>
    {isMimo && <ApiKeyField initial={initial} field={field} optional/>}
    {provider?.balanceModes.some(mode => mode.value === "custom") && <Field label="自定义同步">
      <select className="select" value={draft.balanceMode === "custom" ? "custom" : "default"}
        onChange={event => changeMode(event.target.value === "custom" ? "custom" :
          provider.balanceModes.find(mode => mode.value !== "custom")?.value ?? "auto")}>
        <option value="default">使用平台同步方式</option>
        <option value="custom">自定义接口</option>
      </select>
    </Field>}
    {draft.balanceMode === "custom" && <CustomBalanceFields draft={draft} field={field} patch={patch}/>}
    {provider?.adminKeyHint && <Field label={initial?.hasAdminKey ? "管理员密钥（已保存，留空不修改）" : "管理员密钥（可选）"}
      hint={provider.adminKeyHint}>
      <input className="input" type="password" {...field("adminKey")} autoComplete="off" spellCheck={false}
        placeholder={initial?.hasAdminKey ? "••••••••（留空保持不变）" : "粘贴管理员密钥"}/>
    </Field>}
    <Field label="Base URL" hint={provider?.custom ? "必填，填写 OpenAI 兼容地址，通常以 /v1 结尾" : "默认使用官方地址，用中转或代理时再修改"}>
      <input className="input" {...field("baseUrl")} placeholder={provider?.defaultBaseUrl || "https://example.com/v1"} spellCheck={false}/>
    </Field>
    <Field label="充值页链接">
      <input className="input" {...field("rechargeUrl")} placeholder={provider?.rechargeUrl || "https://…"} spellCheck={false}/>
    </Field>
    <div className="row-2">
      <Field label={percent ? "额度提醒阈值（%）" : "低余额提醒阈值"} hint="低于阈值时提醒，0 为关闭">
        <input className="input" type="number" min={0} step="1" {...field("threshold")}/>
      </Field>
      {!manual && <ManualBalance draft={draft} field={field}/>}
    </div>
    {provider?.adminKeyHint && <Field label="已充值 / 预算总额" hint="用于估算剩余额度">
      <input className="input" type="number" step="0.01" {...field("quotaTotal")} placeholder="留空表示不推算"/>
    </Field>}
    {!isSubscription && <Field label="累计充值（手动补全）" hint="官方接口没有数据时可按账单填写。不会改变余额，接口有值时优先显示接口数据。">
      <div className="row-2">
        <input className="input" aria-label="手动累计充值" type="number" min="0" step="0.01" placeholder="未知请留空" {...field("rechargeTotal")}/>
        <select className="select" aria-label="累计充值币种" {...field("rechargeCurrency")}>
          <option value="CNY">人民币</option><option value="USD">美元</option>
        </select>
      </div>
    </Field>}
    <Field label="备注">
      <input className="input" {...field("note")} placeholder="可选"/>
    </Field>
  </details>;
}
