import { useEffect, useRef, useState } from "react";
import type { SettingsSection } from "../views/settings/sections";
import { events } from "./api";
import { isWorkspacePage, type WorkspacePage } from "./workspacePages";

export function useWorkspaceNavigation() {
  const [view, setView] = useState<WorkspacePage>("accounts");
  const [settingsSection, setSettingsSection] = useState<SettingsSection>("appearance");
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  function navigate(page: WorkspacePage) {
    setPendingFocus(null);
    setView(page);
  }

  function openSettings(section: SettingsSection) {
    setSettingsSection(section);
    navigate("settings");
  }

  useEffect(() => {
    contentRef.current?.scrollTo({ top: 0 });
  }, [view, settingsSection]);

  useEffect(() => {
    const navigation = events.onNavigateMain(page => {
      if (isWorkspacePage(page)) navigate(page);
    });
    const focus = events.onFocusAccount(id => {
      setView("accounts");
      setPendingFocus(id);
    });
    return () => {
      for (const task of [navigation, focus]) void task.then(stop => stop()).catch(() => undefined);
    };
  }, []);

  return { view, navigate, contentRef, settingsSection, setSettingsSection, openSettings, pendingFocus, setPendingFocus };
}
