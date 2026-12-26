import { useState } from "react";
import { api, errText } from "../lib/api";
import { accountInput, accountKind, createAccountDraft, switchAccountProvider, type AccountDraft } from "../lib/accountDraft";
import { useAccountConnection } from "../lib/useAccountConnection";
import { toast } from "../lib/store";
import { useReportQuery } from "../lib/useReportQuery";
import type { AccountView } from "../lib/types";
import { Button, Field, Modal, Notice, Seg } from "./ui";
import { IconTrash } from "./icons";
import { AccountAdvanced } from "./accounts/AccountAdvanced";
import { accountFields, ApiKeyField, CloudAccessFields, LoginFields, ManualBalance } from "./accounts/AccountFields";

export function AccountSheet({ initial, initialBalanceMode, defaultThreshold, onClose, onSaved, onDeleted }: {
  initial: AccountView | null;
  initialBalanceMode?: "manual";
  defaultThreshold: number;
  onClose: () => void;
  onSaved: (view: AccountView) => void;
  onDeleted: (id: string) => void;
}) {
  const { data: providers, error, reload } = useReportQuery("providers", api.listProviders, { activity: false });
  const [edit, setDraft] = useState<AccountDraft | null>(null);
  const draft = edit ?? createAccountDraft(providers?.[0], initial, defaultThreshold, initialBalanceMode);
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const { providerId, balanceMode } = draft;
  const provider = providers?.find(item => item.id === providerId);
  const { isMimo, isChatgpt, isSubscription } = accountKind(providerId);
  const connection = useAccountConnection(providerId, initial?.id);
  const patch = (change: Partial<AccountDraft>) => setDraft(current => ({ ...(current ?? draft), ...change }));
  const field = accountFields(draft, patch);
  const modes = provider?.balanceModes.filter(mode => mode.value !== "custom") ?? [];
  const showLogin = (isMimo && balanceMode === "console") || (isChatgpt && balanceMode !== "manual");
  const showKey = provider?.needsApiKey !== false && !isMimo;
  const link = provider?.docsUrl || provider?.pricingUrl;

  function switchProvider(id: string) {
    const next = providers?.find(item => item.id === id);
    if (initial || !next || saving) return;
    connection.reset();
    setDraft(switchAccountProvider(draft, next, defaultThreshold));
  }

  function changeMode(mode: string) {
    if (mode === balanceMode) return;
    if (showLogin && (connection.loginOpened || connection.connecting)) connection.cancelLogin();
    patch({
      balanceMode: mode,
      manualCurrency: mode === "manual" && !draft.manual.trim() ? (isSubscription ? "%" : "CNY") : draft.manualCurrency,
    });
  }

  async function submit() {
    if (!provider || saving) return;
    try {
      const input = accountInput(draft, provider, initial, connection.connectionId);
      setSaving(true);
      const view = await api.saveAccount(input);
      connection.saved();
      toast(`已保存「${view.label}」`);
      onSaved(view);
    } catch (error) {
      toast(errText(error), "error");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!initial || saving) return;
    setSaving(true);
    try {
      await api.deleteAccount(initial.id);
      toast(`已删除「${initial.label}」`);
      onDeleted(initial.id);
    } catch (error) {
      toast(errText(error), "error");
    } finally {
      setSaving(false);
    }
  }

  function openLink(url: string) {
    void api.openExternal(url).catch(error => toast(errText(error), "error"));
  }

  return <Modal title={initial ? "编辑账户 · " + initial.label : "添加账户"}
    onClose={onClose} wide dismissible={!saving}
    footer={close => confirmingDelete ? <>
      <span className="hint" style={{ marginRight: "auto", alignSelf: "center" }}>删除账户及其登录信息</span>
      <Button disabled={saving} onClick={() => setConfirmingDelete(false)}>取消</Button>
      <Button disabled={saving} variant="danger" onClick={remove}><IconTrash size={14}/>确认删除</Button>
    </> : <>
      {initial && <Button disabled={saving} variant="danger" onClick={() => setConfirmingDelete(true)}>
        <IconTrash size={14}/>删除账户
      </Button>}
      <div className="spacer"/>
      <Button disabled={saving} onClick={close}>取消</Button>
      <Button variant="primary" onClick={submit}
        disabled={saving || !provider || connection.connecting || connection.loginOpened}>
        {saving ? "保存中…" : initial ? "保存" : "保存账户"}
      </Button>
    </>}>
    {error && <Notice tone="error" actions={<Button onClick={reload}>重试读取</Button>}>读取平台失败，{error}</Notice>}
    {!providers && !error && <p role="status">正在读取平台…</p>}
    {providers && <fieldset className="account-form" disabled={saving || confirmingDelete}>
      <Field label="模型供应商">
        <select className="select" value={providerId} onChange={event => switchProvider(event.target.value)} disabled={!!initial}>
          {providers.map(item => <option key={item.id} value={item.id}>
            {item.name}{item.custom ? "" : " · " + item.region}
          </option>)}
        </select>
      </Field>
      {provider && <Notice tone="info" actions={link && <Button size="sm" variant="quiet" onClick={() => openLink(link)}>
        {isMimo || isChatgpt ? "打开官网" : "API Key 在哪拿？"}
      </Button>}>
        <b>① 选平台　② {balanceMode === "manual" ? (isSubscription ? "填写额度" : "填写余额") : showLogin ? "连接账户" : "填写 API Key"}　③ 保存</b>
      </Notice>}
      <div className={showKey ? "row-2" : undefined}>
        <Field label="账户名称" hint="可选，默认使用平台名">
          <input className="input" {...field("label")} placeholder={provider?.name ?? "账户名称"}/>
        </Field>
        {showKey && <ApiKeyField initial={initial} field={field}/>}
      </div>
      {modes.length > 0 && <Field label="同步方式">
        <Seg value={balanceMode} options={modes} onChange={changeMode}/>
      </Field>}
      {balanceMode === "aliyun" && <CloudAccessFields provider={provider} initial={initial} field={field}/>}
      {showLogin && <LoginFields isMimo={isMimo} connection={connection} field={field} openLink={openLink}/>}
      {balanceMode === "manual" && <ManualBalance draft={draft} field={field}/>}
      <AccountAdvanced key={providerId} draft={draft} provider={provider} initial={initial}
        field={field} changeMode={changeMode} patch={patch}/>
    </fieldset>}
  </Modal>;
}
