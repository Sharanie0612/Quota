import { useEffect, useRef, useState } from "react";
import { api, errText } from "../../lib/api";
import { customRequest, type AccountDraft } from "../../lib/accountDraft";
import { toast } from "../../lib/store";
import type { CustomProbe } from "../../lib/types";
import { Button, Field } from "../ui";
import type { AccountFields } from "./AccountFields";

export function CustomBalanceFields({ draft, field, patch }: {
  draft: AccountDraft;
  field: AccountFields;
  patch: (change: Partial<AccountDraft>) => void;
}) {
  const { customMethod, customUrl, customJsonPath, customHeaders, customBody, customCurrency } = draft;
  const [probe, setProbe] = useState<CustomProbe | null>(null);
  const [probing, setProbing] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    setProbe(null);
    setProbing(false);
    return () => { ++generation.current; };
  }, [customUrl, customHeaders, customBody, customMethod, customCurrency]);

  async function runProbe() {
    const current = ++generation.current;
    setProbing(true);
    setProbe(null);
    try {
      const result = await api.probeCustomBalance(customRequest(draft));
      if (current !== generation.current) return;
      setProbe(result);
      if (result.ok) toast("连接成功，请选择余额字段");
      else toast(result.error ?? "测试未通过", "error");
    } catch (error) {
      if (current === generation.current) toast(errText(error), "error");
    } finally {
      if (current === generation.current) setProbing(false);
    }
  }

  return <>
    <div className="row-2">
      <Field label="自定义余额接口地址" hint="需以 http/https 开头，返回值是 JSON 即可">
        <input
          className="input"
          {...field("customUrl")}
          placeholder="https://example.com/api/balance"
          spellCheck={false}
        />
      </Field>
      <Field label="请求方法">
        <select
          className="select"
          {...field("customMethod")}
        >
          <option value="GET">GET</option>
          <option value="POST">POST</option>
        </select>
      </Field>
    </div>
    <Field
      label="请求头"
      hint="保存在配置文件，请勿填写密钥或 Cookie"
    >
      <textarea
        className="input"
        rows={2}
        {...field("customHeaders")}
        placeholder="Accept: application/json"
        spellCheck={false}
      />
    </Field>
    {customMethod === "POST" ? (
      <Field label="请求体" hint="保存在配置文件，请勿填写密钥或 Cookie">
        <textarea
          className="input"
          rows={2}
          {...field("customBody")}
          placeholder='{"page":1}'
          spellCheck={false}
        />
      </Field>
    ) : null}
    <div className="row-2">
      <Field label="金额的 JSON 路径" hint="留空则自动识别；如 data.balance、data.items[0].amount">
        <input
          className="input"
          {...field("customJsonPath")}
          placeholder="留空自动识别"
          spellCheck={false}
        />
      </Field>
      <Field label="币种">
        <select
          className="select"
          {...field("customCurrency")}
        >
          <option value="CNY">CNY 人民币</option>
          <option value="USD">USD 美元</option>
        </select>
      </Field>
    </div>

    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
      <Button size="sm" onClick={() => void runProbe()} disabled={probing || !customUrl.trim()}>
        {probing ? "测试中…" : "测试接口"}
      </Button>
      {probe?.ok && probe.value !== null ? (
        <span className="hint" style={{ margin: 0 }}>
          读到的金额：<b>{probe.value}</b> {probe.currency}
        </span>
      ) : null}
      {probe?.error ? (
        <span className="hint" style={{ margin: 0, color: "var(--red)" }}>
          {probe.error}
        </span>
      ) : null}
    </div>

    {probe && probe.discovered.length > 0 ? (
      <div className="field">
        <label>返回内容里可用的金额字段（点一下即可填入）</label>
        <div className="tag-row">
          {probe.discovered.slice(0, 12).map((d) => (
            <button
              key={d.path}
              type="button"
              className={`chip${customJsonPath === d.path ? " chip-active" : ""}`}
              onClick={() => patch({ customJsonPath: d.path })}
              title="点击填入该路径"
            >
              {d.path} · {d.value}
            </button>
          ))}
        </div>
      </div>
    ) : null}

    {probe && probe.rawPreview ? (
      <div className="field">
        <label>接口原始返回（截断）</label>
        <div className="mono">{probe.rawPreview}</div>
      </div>
    ) : null}
  </>;
}
