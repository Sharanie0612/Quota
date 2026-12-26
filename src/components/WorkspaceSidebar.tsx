import { useEffect, useRef, useState } from "react";
import { IconGrid } from "./icons";
import appIcon from "../../src-tauri/icons/128x128.png";
import { useSlidingHighlight } from "../lib/useSlidingHighlight";
import { GlassMaterial } from "./GlassMaterial";
import { mainPages, toolPages, workspacePages, type WorkspacePage } from "../lib/workspacePages";

interface Props {
  page: WorkspacePage;
  collapsed: boolean;
  count: number;
  lowCount: number;
  version?: string;
  onNavigate: (page: WorkspacePage) => void;
  onToggle: () => void;
}

export function WorkspaceSidebar({ page, collapsed, count, lowCount, version, onNavigate, onToggle }: Props) {
  const inTools = workspacePages[page].group === "tools";
  const [expanded, setExpanded] = useState(inTools);
  const toggle = useRef<HTMLButtonElement>(null);
  const active = inTools && !expanded ? "tools" : page;
  const nav = useSlidingHighlight<HTMLElement>(active);
  // Direct links from the tray and widget must reveal the selected tool too.
  useEffect(() => { setExpanded(inTools); }, [page, inTools]);

  function item(id: WorkspacePage) {
    const { title, icon: Icon, group } = workspacePages[id];
    const selected = active === id;
    const classes = ["nav-item", group === "tools" && "nav-subitem", selected && "active"];
    return <button key={id} type="button" className={classes.filter(Boolean).join(" ")}
      data-motion-active={selected} aria-current={selected ? "page" : undefined}
      aria-label={title} title={title} onClick={() => onNavigate(id)}>
      <Icon size={17}/>
      <span className="nav-label">{title}</span>
      {id === "accounts" && <span className="count">{count || ""}</span>}
    </button>;
  }

  return <aside className="sidebar material-plane" id="main-sidebar">
    <GlassMaterial/>
    <div className="sidebar-header">
      <div className="brand" data-tauri-drag-region>
        <img className="brand-mark" src={appIcon} alt="" aria-hidden="true"/>
        <div className="brand-text"><span className="brand-title">Quota</span></div>
      </div>
      <button type="button" className="sidebar-toggle" aria-label={collapsed ? "展开侧边栏" : "收起侧边栏"}
        title={collapsed ? "展开侧边栏" : "收起侧边栏"} aria-expanded={!collapsed} aria-controls="main-sidebar" onClick={onToggle}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/><path d={collapsed ? "m12 9 3 3-3 3" : "m16 9-3 3 3 3"}/>
        </svg>
      </button>
    </div>
    <nav className="sidebar-nav" ref={nav} aria-label="主导航">
      <span className="motion-highlight" aria-hidden="true"/>
      {mainPages.map(item)}
      <div className="nav-divider" aria-hidden="true"/>
      <button type="button" ref={toggle} className={active === "tools" ? "nav-item active" : "nav-item"}
        aria-label="更多工具" aria-controls="workspace-tools" aria-expanded={expanded}
        title={inTools && !expanded ? "更多工具 · " + workspacePages[page].title : "更多工具"}
        data-motion-active={active === "tools"} onClick={() => setExpanded(open => !open)}>
        <IconGrid size={17}/>
        <span className="nav-label">更多工具</span>
        <span className="nav-chevron" aria-hidden="true"/>
      </button>
      <div id="workspace-tools" role="group" aria-label="更多工具" hidden={!expanded}
        onKeyDown={event => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          setExpanded(false);
          toggle.current?.focus();
        }}>
        {expanded && toolPages.map(item)}
      </div>
      {item("settings")}
    </nav>
    <div className="sidebar-foot">
      {lowCount > 0 && <div className="sidebar-alert" style={{ color: "var(--red)", marginBottom: 6 }}>{lowCount} 个账户额度不足</div>}
      Quota {version}
    </div>
  </aside>;
}
