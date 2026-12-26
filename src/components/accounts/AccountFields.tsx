import type { ChangeEvent } from "react";
import type { AccountDraft } from "../../lib/accountDraft";
import { accountKind } from "../../lib/accountDraft";
import type { AccountView, ProviderView } from "../../lib/types";
import type { useAccountConnection } from "../../lib/useAccountConnection";
import { Button, Field, Notice } from "../ui";

type Editable = Exclude<keyof AccountDraft, "providerId" | "balanceMode">;
export function accountFields(draft: AccountDraft, patch: (fields: Partial<AccountDraft>) => void) {
  return (key: Editable) => ({
    value: draft[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      patch({ [key]: event.target.value }),
  });
}
export type AccountFields = ReturnType<typeof accountFields>;

export function ApiKeyField({ initial, field, optional }: {
  initial: AccountView | null;
  field: AccountFields;
  optional?: boolean;
}) {
  return <Field label={initial?.hasKey ? "API Key（已保存，留空不修改）" : "API Key"}
    hint={optional ? "可选，用于同步模型列表" : undefined}>
    <input className="input" type="password" {...field("apiKey")} autoComplete="off" spellCheck={false}
      placeholder={initial?.hasKey ? "••••••••（留空保持不变）" : "粘贴 API Key"}/>
  </Field>;
}

export function ManualBalance({ draft, field }: { draft: AccountDraft; field: AccountFields }) {
  const { isSubscription } = accountKind(draft.providerId);
  const fallback = draft.balanceMode !== "manual";
  const units = isSubscription ? (draft.providerId === "mimo-plan" ? ["%", "Credits"] : ["%"]) : ["CNY", "USD"];
  if (!units.includes(draft.manualCurrency)) units.push(draft.manualCurrency);
  const label = isSubscription ? (fallback ? "备用手动额度" : "手动剩余额度") : "手动余额";
  const hint = fallback ? "同步失败时使用" : isSubscription ? "百分比填写最紧张窗口的剩余值" : "填写当前余额";
  return <Field label={label} hint={hint}>
    <div style={{ display: "flex", gap: 8 }}>
      <input className="input" type="number" step="0.01" placeholder="留空表示不使用" {...field("manual")}/>
      <select className="select" aria-label={(fallback ? "备用" : "") + (isSubscription ? "手动额度单位" : "手动余额币种")}
        style={{ width: 92 }} {...field("manualCurrency")}>
        {units.map(unit => <option key={unit} value={unit}>{unit}</option>)}
      </select>
    </div>
  </Field>;
}

export function CloudAccessFields({ provider, initial, field }: {
  provider?: ProviderView; initial: AccountView | null; field: AccountFields;
}) {
  return <>
    <Notice tone="info">填写阿里云 AccessKey 后即可读取阿里云账户可用额度，并参与低余额提醒。</Notice>
    <div className="row-2">
      <Field label={initial?.hasAccessKey ? "阿里云 AccessKey ID（已保存，留空不修改）" : "阿里云 AccessKey ID"}
        hint={provider?.accessKeyHint}>
        <input className="input" {...field("accessKeyId")} autoComplete="off" spellCheck={false}
          placeholder={initial?.hasAccessKey ? "••••••（留空保持不变）" : "LTAI…"}/>
      </Field>
      <Field label="阿里云 AccessKey Secret">
        <input className="input" type="password" {...field("accessKeySecret")} autoComplete="off" spellCheck={false}
          placeholder={initial?.hasAccessKey ? "••••••••（留空保持不变）" : "粘贴 Secret"}/>
      </Field>
    </div>
  </>;
}

export function LoginFields({ isMimo, connection, field, openLink }: {
  isMimo: boolean;
  connection: ReturnType<typeof useAccountConnection>;
  field: AccountFields;
  openLink: (url: string) => void;
}) {
  const { choices, source, setSource, connecting, connect, loginOpened, cancelLogin,
    loginStatus, loginError, connectionId } = connection;
  return <div className="connection-panel">
    <h3>{isMimo ? "连接小米账户" : "连接 ChatGPT"}</h3>
    <p>{connectionId ? "已连接，保存后开始同步" : isMimo
      ? "登录信息安全保存在本机，后续自动复用。需要验证时才重新扫码。"
      : "使用本机已登录的 Codex，查看订阅内的 Codex 额度。"}</p>
    {isMimo && choices.length > 0 && <Field label="使用已连接的小米账户" hint="余额和订阅可共用一次登录，多个小米账号请按名称选择。">
      <div className="tag-row">
        <select className="select" aria-label="已连接的小米账户" value={source} onChange={e => setSource(e.target.value)} disabled={connecting}>
          {choices.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
        <Button onClick={() => void connect(true)} disabled={connecting || !source}>使用此账户</Button>
      </div>
    </Field>}
    <div className="tag-row">
      <Button variant="primary" onClick={() => void connect()} disabled={connecting || loginOpened}>
        {connecting ? "连接中…" : isMimo ? choices.length ? "登录另一个小米账户" : "登录小米" : "连接本机登录"}
      </Button>
      {isMimo && loginOpened && <Button onClick={cancelLogin}>取消登录</Button>}
      {!isMimo && <Button onClick={() => openLink("https://chatgpt.com/codex")}>打开 Codex</Button>}
    </div>
    {isMimo && loginStatus && <div className={"mimo-login-status" + (loginError ? " error" : "")} role="status">{loginStatus}</div>}
    {isMimo && <details className="advanced">
      <summary>其他连接方式</summary>
      <Field label="登录 Cookie" hint="保存在系统凭据管理器">
        <textarea className="input" rows={2} {...field("consoleCookie")} autoComplete="off" spellCheck={false}/>
      </Field>
    </details>}
  </div>;
}
