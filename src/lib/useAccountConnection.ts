import { useEffect, useRef, useState } from "react";
import { api, errText } from "./api";
import { accountKind } from "./accountDraft";
import { toast } from "./store";

function discard(id: string | null) {
  if (id) void api.discardConnection(id).catch(() => undefined);
}

// A connection belongs to one open form. Native code consumes it after a successful
// save. Cancellation, switching platforms and replies from old attempts release it.
export function useAccountConnection(providerId: string, initialId?: string) {
  const { isMimo } = accountKind(providerId);
  const [choices, setChoices] = useState<{ id: string; label: string }[]>([]);
  const [source, setSource] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [loginOpened, setLoginOpened] = useState(false);
  const [loginStatus, setLoginStatus] = useState("");
  const [loginError, setLoginError] = useState(false);
  const [connectionId, setConnectionId] = useState<string | null>(null);
  const staged = useRef<string | null>(null);
  const attempt = useRef(0);

  useEffect(() => {
    if (!isMimo) return;
    let active = true;
    void api.listMimoConnections().then(list => {
      if (!active) return;
      const available = list.filter(item => item.id !== initialId);
      setChoices(available);
      setSource(available[0]?.id ?? "");
    }).catch(error => { if (active) toast(errText(error), "error"); });
    return () => { active = false; };
  }, [isMimo, initialId]);

  useEffect(() => () => {
    ++attempt.current;
    discard(staged.current);
    staged.current = null;
    if (isMimo) void api.cancelMimoLogin().catch(() => undefined);
  }, [isMimo, providerId]);

  function stage(id: string, message: string) {
    if (staged.current !== id) discard(staged.current);
    staged.current = id;
    setConnectionId(id);
    setLoginOpened(false);
    toast(message);
  }

  function cancelLogin() {
    ++attempt.current;
    setConnecting(false);
    setLoginOpened(false);
    setLoginStatus("已取消登录");
    setLoginError(false);
    if (isMimo) void api.cancelMimoLogin().catch(() => undefined);
  }

  function reset() {
    ++attempt.current;
    setLoginOpened(false);
    setConnecting(false);
    setLoginError(false);
    discard(staged.current);
    staged.current = null;
    setConnectionId(null);
    setLoginStatus("");
  }

  useEffect(() => {
    if (!loginOpened || !isMimo) return;
    const current = attempt.current;
    let live = true;
    let timer: number | undefined;
    const valid = () => live && current === attempt.current;
    const poll = async () => {
      try {
        const status = await api.pollMimoLogin(providerId);
        if (!valid()) return discard(status.connectionId);
        setLoginStatus(status.message);
        setLoginError(false);
        if (status.connectionId) return stage(status.connectionId, "小米已自动连接，保存账户后开始同步");
        if (status.state === "closed") return setLoginOpened(false);
      } catch (error) {
        if (!valid()) return;
        setLoginStatus(errText(error));
        setLoginError(true);
      }
      timer = window.setTimeout(poll, 3000);
    };
    void poll();
    return () => { live = false; window.clearTimeout(timer); };
  }, [loginOpened, isMimo, providerId]);

  async function connect(reuse = false) {
    const current = ++attempt.current;
    setConnecting(true);
    setLoginError(false);
    setLoginStatus("");
    setLoginOpened(false);
    try {
      if (isMimo && !reuse) {
        await api.startMimoLogin(initialId);
        if (current !== attempt.current) return;
        setLoginStatus("正在等待官方窗口登录，完成后将自动连接…");
        setLoginOpened(true);
        return;
      }
      if (loginOpened) await api.cancelMimoLogin();
      if (current !== attempt.current) return;
      const id = isMimo ? await api.reuseMimoConnection(source, providerId) : await api.connectChatgpt();
      if (current !== attempt.current) return discard(id);
      stage(id, isMimo ? "已使用同一小米登录，无需再次扫码" : "连接成功");
    } catch (error) {
      if (current === attempt.current) toast(errText(error), "error");
    } finally {
      if (current === attempt.current) setConnecting(false);
    }
  }

  return {
    choices, source, setSource, connecting, connect, loginOpened, cancelLogin,
    loginStatus, loginError, connectionId, reset,
    saved() { staged.current = null; },
  };
}
