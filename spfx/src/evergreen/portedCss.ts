// Evergreen CE styles. Ported from the TenantRain Evergreen dashboard stylesheet, reduced to
// the classes this UI renders and scoped under .evg-ce so nothing leaks into the host page
// (SharePoint or Copilot). Themes are .evg-ce[data-theme="..."]; dark ones also get .is-dark.
// Additions specific to CE live in EXTRA_CSS at the bottom.

export const PORTED_CSS: string = `
.evg-ce {--ink-soft:var(--ink-2); --ink-faint:var(--ink-3); --paper:var(--bg); --line-soft:var(--line); --accent-bg:var(--accent-soft); --crit:var(--risk); --navy:var(--ink); --global-blue:var(--ink-2); --conf-blue:var(--accent); --green:var(--ok); --orange:var(--warn); --purple:#7719AA; --purple-light:#9B3FCB; --gray:var(--line); --gray-light:var(--bg); --gray-mid:var(--line-soft); --white:var(--card); --border:var(--line); --shadow:var(--sh-sm); --pill-active-bg:var(--navy); --pill-active-fg:var(--nav-ink); --pill-idle-bg:var(--white); --pill-idle-fg:var(--ink-soft); --pill-idle-border:var(--gray-mid); --pill-hover-bg:var(--gray-light); --pill-hover-fg:var(--navy); --ok-bg:color-mix(in srgb, var(--ok) 15%, transparent); --warn-bg:color-mix(in srgb, var(--warn) 16%, transparent); --crit-bg:color-mix(in srgb, var(--risk) 15%, transparent); --done-bg:color-mix(in srgb, var(--done) 14%, transparent);}
.evg-ce {font-family: var(--font); font-size: 14px; line-height: 1.55; margin: 0; padding: 0; color: var(--ink); background: var(--paper); -webkit-font-smoothing: antialiased;}
.evg-ce {overflow-x:clip}
.evg-ce {--mast-h:64px; --font: "IBM Plex Sans", "Segoe UI", system-ui, sans-serif; --mono: "IBM Plex Mono", Consolas, monospace; --bg:#F3F4F7; --card:#FFFFFF; --rail-bg:#E5E7F0; --panel:#FFFFFF; --line:#E7E9EE; --line-2:#DDE0E7; --ink:#191B21; --ink-2:#585F6C; --ink-3:#949AA6; --accent:#4B57DE; --accent-2:#3E49C4; --accent-ink:#FFFFFF; --accent-soft:#EDEEFD; --accent-line:#D3D7FA; --chip:#F1F3F6; --chip-ink:#434A54; --badge:#EDEFF3; --badge-ink:#727984; --ok:#1FB574; --nav:#161A27; --nav-ink:#FFFFFF; --logo-bg:#14161C; --logo-ink:#FFFFFF; --risk:#D9553B; --risk-soft:#FCEBE7; --r-card:8px; --r-panel:7px; --r-ctrl:6px; --r-chip:5px; --r-pill:999px; --sh-sm:0 1px 2px rgba(17,24,39,.05),0 1px 3px rgba(17,24,39,.04); --sh-md:0 6px 18px rgba(17,24,39,.07),0 2px 6px rgba(17,24,39,.04); --sh-pop:0 18px 44px rgba(17,24,39,.18),0 6px 14px rgba(17,24,39,.08); --cat-1:#f97316; --cat-2:#0c1829; --cat-3:#0891b2; --cat-4:#059669; --cat-5:#9B3FCB; --cat-6:#1A428A; --cat-7:#7719AA; --cat-8:#C73E1D; --cat-9:#d97706; --warn:#9a6a08; --done:#5b6b85; --radius:10px; --pill-radius:12px; --pill-pad:4px 11px; --pill-font:11.5px; --cb-orange:#C46A00; --cb-orange-bg:#fbeede; --st-reviewed:#4c9a63; --st-noaction:#3f7cc0; --st-tracking:#d68a34;}
.evg-ce[data-theme="light"] {--bg:#EAF1F8; --card:#FFFFFF; --rail-bg:#DCE8F4; --panel:#FFFFFF; --line:#D3E0EC; --line-2:#BBCEE0; --ink:#00263A; --ink-2:#3B566B; --ink-3:#7891A5; --accent:#1A428A; --accent-2:#12336E; --accent-ink:#FFFFFF; --accent-soft:#DEEAF8; --accent-line:#B3CBE6; --chip:#E2ECF7; --chip-ink:#1A428A; --badge:#DCEAF6; --badge-ink:#33618F; --ok:#4FA531; --nav:#00263A; --nav-ink:#FFFFFF; --logo-bg:#00263A; --logo-ink:#FFFFFF; --risk:#E4572E; --risk-soft:#FCEAE2;}
.evg-ce[data-theme="dark"] {--bg:#001723; --card:#062B40; --rail-bg:#04212F; --panel:#083247; --line:#123D54; --line-2:#1C4A63; --ink:#EAF2F8; --ink-2:#A7BECD; --ink-3:#6E8698; --accent:#3CB4E5; --accent-2:#63C6EC; --accent-ink:#00263A; --accent-soft:#0E3A52; --accent-line:#1D5474; --chip:#0E3A52; --chip-ink:#9FD6F1; --badge:#0C3247; --badge-ink:#8FA8B8; --ok:#6ABF4B; --nav:#0E3A52; --nav-ink:#EAF2F8; --logo-bg:#EAF2F8; --logo-ink:#00263A; --risk:#FC7C55; --risk-soft:#3A2016; --warn:#E0A93A; --done:#8FA8B8; --purple:#C48DE0; --cat-1:#F59E4B; --cat-2:#8FB3D6; --cat-3:#3CB4E5; --cat-4:#6ABF4B; --cat-5:#C48DE0; --cat-6:#6AA6E8; --cat-7:#A97BD6; --cat-8:#FC7C55; --cat-9:#E8B44A; --sh-sm:0 1px 2px rgba(0,0,0,.4); --sh-md:0 6px 18px rgba(0,0,0,.45); --sh-pop:0 20px 46px rgba(0,0,0,.6),0 6px 14px rgba(0,0,0,.5);}
.evg-ce[data-theme="mono"] {--bg:#EDEDED; --card:#FFFFFF; --rail-bg:#DFDFDF; --panel:#FFFFFF; --line:#DADADA; --line-2:#C4C4C4; --ink:#111111; --ink-2:#464646; --ink-3:#8A8A8A; --accent:#111111; --accent-2:#000000; --accent-ink:#FFFFFF; --accent-soft:#E6E6E6; --accent-line:#CCCCCC; --chip:#F0F0F0; --chip-ink:#2C2C2C; --badge:#EAEAEA; --badge-ink:#666666; --ok:#111111; --nav:#111111; --nav-ink:#FFFFFF; --logo-bg:#111111; --logo-ink:#FFFFFF; --risk:#111111; --risk-soft:#E8E8E8; --warn:#5E5E5E; --done:#8A8A8A; --purple:#6E6E6E; --cat-1:#2B2B2B; --cat-2:#5C5C5C; --cat-3:#808080; --cat-4:#A2A2A2; --cat-5:#3F3F3F; --cat-6:#6E6E6E; --cat-7:#909090; --cat-8:#484848; --cat-9:#B4B4B4;}
.evg-ce[data-theme="terminal"] {--bg:#050A07; --card:#0A130D; --rail-bg:#081109; --panel:#0A150E; --line:#153B26; --line-2:#1E5033; --ink:#4DFF88; --ink-2:#3BC46C; --ink-3:#2C7A4B; --accent:#39FF88; --accent-2:#7BFFAE; --accent-ink:#03140A; --accent-soft:#0E2417; --accent-line:#1C4A2E; --chip:#0E2116; --chip-ink:#5FE596; --badge:#0E2116; --badge-ink:#3FB574; --ok:#39FF88; --nav:#123A24; --nav-ink:#B6FFD0; --logo-bg:#39FF88; --logo-ink:#03140A; --risk:#FF5C5C; --risk-soft:#241010; --warn:#39FF88; --done:#3BC46C; --purple:#7BFFAE; --cat-1:#39FF88; --cat-2:#1FA85C; --cat-3:#7BFFAE; --cat-4:#2ECF6E; --cat-5:#4DFF88; --cat-6:#35C972; --cat-7:#86E0A5; --cat-8:#2E8B57; --cat-9:#5FE596;}
.evg-ce[data-theme="terminal"] {font-family:var(--mono)}
.evg-ce[data-theme="vaporwave"] {--bg:#1A1033; --card:#251748; --rail-bg:#1F123C; --panel:#2B1A54; --line:#3A2670; --line-2:#4C3088; --ink:#F6EAFF; --ink-2:#CBA9F2; --ink-3:#9079C6; --accent:#FF6AD5; --accent-2:#00E5D0; --accent-ink:#1A1033; --accent-soft:#3A1E60; --accent-line:#5A2E86; --chip:#33216E; --chip-ink:#B9A2F2; --badge:#33216E; --badge-ink:#00E5D0; --ok:#00E5C0; --nav:#FF6AD5; --nav-ink:#1A1033; --logo-bg:#FF6AD5; --logo-ink:#1A1033; --risk:#FF5C7A; --risk-soft:#3A1030; --warn:#FFD86B; --done:#9079C6; --purple:#C77EFF; --cat-1:#FF6AD5; --cat-2:#00E5D0; --cat-3:#4DE1FF; --cat-4:#B96BFF; --cat-5:#FF9E5A; --cat-6:#6A7BFF; --cat-7:#C77EFF; --cat-8:#FF5C7A; --cat-9:#FFD86B;}
.evg-ce[data-theme="vaporwave"] {background:linear-gradient(180deg,#140A2B 0%,#1E0F3F 34%,#3A1A5C 52%,#7A3A6E 60%,#2A1550 66%,#160C32 100%) fixed}
.evg-ce[data-theme="vaporwave"]::before,
.evg-ce[data-theme="vaporwave"]::after {content:"";position:fixed;z-index:-1;pointer-events:none}
.evg-ce[data-theme="vaporwave"]::after {right:4vw;top:calc(52vh - 27vmin);width:54vmin;height:54vmin;border-radius:50%;overflow:hidden; background:repeating-linear-gradient(180deg,rgba(22,12,50,0) 0 8px,#160C32 8px 11px) bottom/100% 48% no-repeat,linear-gradient(180deg,#FFCE72 0%,#FF9E5A 28%,#FF6AD5 66%,#E0479C 100%); box-shadow:0 0 90px 10px rgba(255,120,190,.45),0 0 40px 4px rgba(255,158,90,.35);}
.evg-ce[data-theme="vaporwave"]::before {left:-60%;right:-60%;top:calc(52vh + 27vmin);bottom:-70vh; background-image:repeating-linear-gradient(90deg,rgba(0,229,208,0) 0 78px,rgba(0,229,208,.55) 78px 80px),repeating-linear-gradient(0deg,rgba(255,106,213,0) 0 38px,rgba(0,229,208,.40) 38px 40px); transform:perspective(30vh) rotateX(82deg);transform-origin:top center;}
.evg-ce[data-theme="vaporwave"] .masthead {--nav-ink:#F6EAFF;background:rgba(26,16,51,.74);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);border-bottom:1px solid rgba(255,106,213,.55)}
.evg-ce[data-theme="vaporwave"] .card {background:rgba(37,23,72,.80);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px)}
.evg-ce[data-theme="bauhaus"] {--bg:#ECE8DD; --card:#FBFAF4; --rail-bg:#E2DDCC; --panel:#FBFAF4; --line:#D7D1BE; --line-2:#151310; --ink:#151310; --ink-2:#403A31; --ink-3:#6E665A; --accent:#1F52A6; --accent-2:#D8321B; --accent-ink:#FFFFFF; --accent-soft:#E6ECF7; --accent-line:#151310; --chip:#EDE9DC; --chip-ink:#151310; --badge:#E5E0D1; --badge-ink:#151310; --ok:#2E7D32; --nav:#151310; --nav-ink:#F4B200; --logo-bg:#151310; --logo-ink:#F4B200; --risk:#D8321B; --risk-soft:#F7E2DE; --warn:#C8901A; --done:#5A6472; --purple:#7A4F9E; --cat-1:#2864B0; --cat-2:#1C2A4A; --cat-3:#2E8C8C; --cat-4:#4B8B3B; --cat-5:#E0929E; --cat-6:#F0A81C; --cat-7:#7A4F9E; --cat-8:#D3341F; --cat-9:#E36A1E;}
.evg-ce[data-theme="sepia"] {--bg:#EFE6D6; --card:#FBF5EA; --rail-bg:#E5D9C4; --panel:#FBF5EA; --line:#E0D2BA; --line-2:#D0BE9F; --ink:#3B2F22; --ink-2:#6A5A45; --ink-3:#9B8A71; --accent:#9A6A2F; --accent-2:#7C5320; --accent-ink:#FBF5EA; --accent-soft:#EFE1CB; --accent-line:#D8C4A2; --chip:#EDE0CA; --chip-ink:#5A4A34; --badge:#EBDCC5; --badge-ink:#8A7658; --ok:#5B7C3A; --nav:#3B2F22; --nav-ink:#EFE6D6; --logo-bg:#3B2F22; --logo-ink:#EFE6D6; --risk:#B4502A; --risk-soft:#F1DCCF; --warn:#8A6A2F; --done:#6A5A45; --purple:#7A5A8A; --cat-1:#9A6A2F; --cat-2:#4A3B2A; --cat-3:#6E7B5E; --cat-4:#5B7C3A; --cat-5:#8A5A6A; --cat-6:#7C6A45; --cat-7:#7A5A8A; --cat-8:#B4502A; --cat-9:#C08B4F;}
.evg-ce[data-theme="glass"] {--bg:#E9EEF9; --card:rgba(255,255,255,0.44); --rail-bg:rgba(255,255,255,0.36); --panel:rgba(255,255,255,0.66); --line:rgba(255,255,255,0.6); --line-2:rgba(90,110,150,0.34); --ink:#17203A; --ink-2:#3D4A66; --ink-3:#6B7791; --accent:#3B6FE0; --accent-2:#2C56C0; --accent-ink:#FFFFFF; --accent-soft:rgba(59,111,224,0.16); --accent-line:rgba(59,111,224,0.4); --chip:rgba(255,255,255,0.5); --chip-ink:#2E3A54; --badge:rgba(255,255,255,0.5); --badge-ink:#5A6684; --ok:#12A97B; --nav:#17203A; --nav-ink:#FFFFFF; --logo-bg:#17203A; --logo-ink:#FFFFFF; --risk:#D64545; --risk-soft:rgba(214,69,69,0.16); --warn:#B58A4A; --done:#6B7791; --purple:#8E6BB0; --cat-1:#6E86C9; --cat-2:#4C5A72; --cat-3:#5FA3B0; --cat-4:#5FA07A; --cat-5:#B58FC4; --cat-6:#5C6FB0; --cat-7:#8E6BB0; --cat-8:#C77E7A; --cat-9:#C79A5E; --sh-sm:0 1px 2px rgba(30,50,90,.08); --sh-md:0 8px 26px rgba(30,50,90,.16); --sh-pop:0 20px 50px rgba(30,50,90,.24);}
.evg-ce[data-theme="glass"] {background:linear-gradient(135deg,#c3d4f7 0%,#e6d4f5 46%,#cfecff 100%) fixed}
.evg-ce[data-theme="glass"] .masthead,
.evg-ce[data-theme="glass"] .gear-menu,
.evg-ce[data-theme="glass"] .lookmenu,
.evg-ce[data-theme="glass"] .card,
.evg-ce[data-theme="glass"] .mast-menu {-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5)}
.evg-ce[data-theme="glass"] .gear-menu,
.evg-ce[data-theme="glass"] .lookmenu,
.evg-ce[data-theme="glass"] .mast-menu {background:rgba(255,255,255,.92)}
.evg-ce .masthead {background:var(--nav);color:var(--nav-ink);padding:0;position:sticky;top:0;z-index:200;box-shadow:0 2px 8px rgba(0,0,0,.22)}
.evg-ce .masthead-inner {max-width:1460px;margin:0 auto;padding:0 28px;display:flex;align-items:center;gap:18px;height:64px}
.evg-ce .mast-mark {display:flex;align-items:center;gap:11px;font-weight:600;font-size:1.06rem;letter-spacing:.01em;flex-shrink:0}
.evg-ce .mast-search {flex:1 1 auto;display:flex;justify-content:center;min-width:0}
.evg-ce .mast-search .search-bar {position:relative;width:100%;max-width:460px;margin:0}
.evg-ce .mast-search .search-input {padding:7px 34px;font-size:13px;color:var(--nav-ink);background:color-mix(in srgb, var(--nav-ink) 12%, transparent);border:1px solid color-mix(in srgb, var(--nav-ink) 22%, transparent);border-radius:8px;box-shadow:none}
.evg-ce .mast-search .search-input::placeholder {color:color-mix(in srgb, var(--nav-ink) 55%, transparent)}
.evg-ce .mast-search .search-input:focus {border-color:color-mix(in srgb, var(--nav-ink) 45%, transparent);background:color-mix(in srgb, var(--nav-ink) 16%, transparent);box-shadow:0 0 0 3px color-mix(in srgb, var(--nav-ink) 12%, transparent)}
.evg-ce .mast-search .search-icon {left:11px;color:color-mix(in srgb, var(--nav-ink) 55%, transparent)}
.evg-ce .mast-search .search-tail {position:absolute;top:50%;right:6px;transform:translateY(-50%);display:none;align-items:center;gap:3px;padding:2px 3px 2px 11px;border-radius:999px;background:color-mix(in srgb, var(--nav-ink) 15%, transparent)}
.evg-ce .mast-search .search-meta {position:static;transform:none;margin:0;font-size:11px;letter-spacing:.02em;color:color-mix(in srgb, var(--nav-ink) 70%, transparent);white-space:nowrap;pointer-events:none;min-height:0}
.evg-ce .mast-search .search-tail .search-clear {position:static;top:auto;right:auto;transform:none;display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;line-height:1;background:color-mix(in srgb, var(--nav-ink) 26%, transparent);color:var(--nav-ink)}
.evg-ce .mast-search .search-tail .search-clear:hover {background:var(--orange);color:var(--white)}
.evg-ce .brand-logo {display:block;flex-shrink:0;margin-left:-43px}
.evg-ce .mast-logo-sm {display:none;align-items:center;gap:1px;font-weight:800;font-size:1.18rem;letter-spacing:-.01em;color:var(--nav-ink);flex-shrink:0}
.evg-ce .mast-logo-sm b {font-weight:800}
.evg-ce .mast-logo-sm .lr-accent {color:#6ea3f5}
.evg-ce .mast-divider {width:1px;height:22px;background:color-mix(in srgb, var(--nav-ink) 18%, transparent);margin:0 3px}
.evg-ce .mast-mark .pulse {width:10px;height:10px;border-radius:50%;background:#34c178;box-shadow:0 0 0 0 rgba(52,193,120,.45);animation: evg-pulse 2.4s infinite;flex-shrink:0}
@keyframes evg-pulse {0%{box-shadow:0 0 0 0 rgba(52,193,120,.45)}70%{box-shadow:0 0 0 7px rgba(52,193,120,0)}100%{box-shadow:0 0 0 0 rgba(52,193,120,0)}}
.evg-ce .mast-right {margin-left:auto;display:flex;align-items:center;gap:14px;font-size:.78rem;color:color-mix(in srgb, var(--nav-ink) 62%, transparent)}
.evg-ce .byline {display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:flex-end;font-size:.76rem;color:color-mix(in srgb, var(--nav-ink) 62%, transparent)}
.evg-ce .byline #metaCompany {color:color-mix(in srgb, var(--nav-ink) 80%, transparent);font-weight:500}
.evg-ce .company {white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:260px;color:color-mix(in srgb, var(--nav-ink) 80%, transparent)}
.evg-ce .mast-trigger {display:flex;align-items:center;gap:8px;background:none;border:none;color:inherit;font:inherit;padding:2px 4px;margin:-2px -4px;border-radius:7px;cursor:pointer}
.evg-ce .mast-trigger:hover {background:color-mix(in srgb, var(--nav-ink) 8%, transparent)}
.evg-ce .mast-name {font-weight:600;font-size:1.06rem;letter-spacing:.01em;color:var(--nav-ink)}
.evg-ce .mast-sub {font-size:.78rem;color:color-mix(in srgb, var(--nav-ink) 62%, transparent);font-weight:400;margin-left:2px}
.evg-ce .mast-trigger .mast-sub {margin-left:0}
.evg-ce .mast-trigger:hover .mast-sub {color:color-mix(in srgb, var(--nav-ink) 80%, transparent)}
.evg-ce .mast-product {position:relative;display:flex;align-items:center;gap:11px}
.evg-ce .share-btn {border:1px solid var(--line);background:var(--card);border-radius:7px;width:30px;height:30px;display:inline-flex;align-items:center;justify-content:center;color:var(--ink-faint);cursor:pointer;transition:all .15s;padding:0}
.evg-ce .share-btn:hover {border-color:var(--accent);color:var(--accent)}
.evg-ce .share-btn[aria-expanded="true"] {border-color:var(--accent);color:var(--accent);background:var(--accent-bg)}
.evg-ce .share-menu {position:absolute;min-width:190px;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 34px rgba(8,15,30,.34);padding:6px;z-index:300;display:none}
.evg-ce .share-menu.open {display:block}
.evg-ce .share-item {display:flex;align-items:center;gap:9px;width:100%;box-sizing:border-box;text-align:left;padding:9px 11px;border-radius:7px;border:none;background:none;color:var(--ink);font:inherit;font-size:.86rem;cursor:pointer}
.evg-ce .share-item:hover {background:var(--accent-bg)}
.evg-ce .share-item svg {flex:none;color:var(--ink-faint)}
.evg-ce .share-item:hover svg {color:var(--accent)}
.evg-ce .mast-controls {display:flex;align-items:center;gap:8px;flex-shrink:0}
.evg-ce .gear-wrap {position:relative;display:flex;align-items:center}
.evg-ce .gear-toggle {display:flex;align-items:center;justify-content:center;padding:5px;background:transparent;border:none;border-radius:8px;color:color-mix(in srgb, var(--nav-ink) 62%, transparent);cursor:pointer;transition:background .15s,color .15s}
.evg-ce .gear-toggle svg {display:block;width:22px;height:22px}
.evg-ce .gear-toggle:hover,
.evg-ce .gear-wrap.open .gear-toggle {background:color-mix(in srgb, var(--nav-ink) 10%, transparent);color:var(--nav-ink)}
.evg-ce .gear-menu {position:absolute;top:calc(100% + 10px);right:0;min-width:184px;background:var(--card);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 34px rgba(8,15,30,.34);padding:6px;z-index:60;display:none}
.evg-ce .gear-wrap.open .gear-menu {display:block}
.evg-ce .gear-menu-item {display:block;width:100%;box-sizing:border-box;text-align:left;padding:9px 11px;border-radius:7px;text-decoration:none;color:var(--ink);font:inherit;font-size:.86rem;background:none;border:none;cursor:pointer}
.evg-ce .gear-menu-item:hover {background:var(--accent-bg)}
.evg-ce .gear-overlay {position:fixed;inset:0;background:rgba(8,15,30,.45);display:none;align-items:center;justify-content:center;z-index:300}
.evg-ce .gear-overlay.open {display:flex}
.evg-ce.is-dark .gear-chip .gc-size {border-color:#27384e}
.evg-ce.is-dark .gear-chip .gc-size-btn {background:#101b2d;color:#8aa0bf;border-color:#27384e}
.evg-ce.is-dark .gear-chip .gc-size-btn.active {background:var(--accent);color:var(--nav-ink)}
.evg-ce.is-dark .gear-alert-row {background:#0d1a2e;border-color:#1a2d3d}
.evg-ce .layout {display: flex; align-items: flex-start; gap: 20px; max-width: 1460px; margin: 0 auto; padding: 22px 28px 80px;}
.evg-ce .main-content {flex: 1 1 auto; min-width: 0; position: relative; z-index: 0;}
.evg-ce .filter-rail {position: sticky; top: var(--mast-h); align-self: flex-start; z-index: 1; flex: 0 0 262px; width: 262px; max-height: calc(100vh - var(--mast-h)); display: flex; flex-direction: column; background: var(--white); border: 1px solid var(--gray-mid); border-radius: var(--radius); box-shadow: var(--shadow);}
.evg-ce .rail-scroll {flex: 1 1 auto; overflow-y: auto; overflow-x: visible; padding: 4px 4px 8px;}
.evg-ce .rail-section {padding: 9px 11px; border-bottom: 1px solid var(--gray-light);}
.evg-ce .rail-section:last-child {border-bottom: none;}
.evg-ce .facet-clear {border: none; background: none; color: var(--ink-soft); cursor: pointer; font-size: 15px; line-height: 1; padding: 0 3px; border-radius: 4px;}
.evg-ce .facet-clear:hover {color: #c0392b; background: var(--gray-light);}
.evg-ce .facet-all {border: none; background: none; color: var(--ink-soft); cursor: pointer; font-size: 13px; line-height: 1; padding: 0 3px; border-radius: 4px;}
.evg-ce .facet-all:hover {color: #1e8e3e; background: var(--gray-light);}
.evg-ce.is-dark .facet-all:hover,
.evg-ce.is-dark .facet-clear:hover {background: #121f35;}
.evg-ce .rail-section .search-bar {width: 100%; min-width: 0; margin: 0;}
.evg-ce .rail-section .filter-label {display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--ink-soft); margin-bottom: 5px;}
.evg-ce .rail-section .date-input {flex: 1 1 auto; min-width: 0;}
.evg-ce .rail-links {display: flex; gap: 8px; margin-top: 4px;}
.evg-ce .rail-flyout-trigger {display: flex; align-items: center; justify-content: flex-start; gap: 8px; width: 100%; background: none; border: none; padding: 7px 6px; margin: 0; font: inherit; font-size: 13px; color: var(--ink); cursor: pointer; border-radius: 6px;}
.evg-ce .rail-flyout-trigger:hover {background: var(--gray-light);}
.evg-ce .rail-flyout-trigger.drawer-open {background: var(--pill-active-bg); color: var(--pill-active-fg); font-weight: 600;}
.evg-ce .rail-flyout-trigger .caret-btn {margin-left: auto; border: none; background: none; color: var(--ink-soft); font-size: 12px; transition: transform .18s;}
.evg-ce .rail-flyout-trigger.drawer-open .caret-btn {color: var(--pill-active-fg); transform: rotate(90deg);}
.evg-ce .filter-rail .drawer {position: fixed; margin: 0; z-index: 160; width: min(360px, 92vw); max-height: min(70vh, 520px); overflow-y: auto;}
.evg-ce .rail-notch {position: fixed; display: none; width: 12px; height: 12px; z-index: 161; background: var(--white); border-top: 1px solid var(--gray-mid); border-left: 1px solid var(--gray-mid); transform: rotate(45deg); border-top-left-radius: 2px; pointer-events: none;}
.evg-ce .rail-notch.show {display: block;}
.evg-ce.is-dark .rail-notch {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce .rail-footer {flex: none; border-top: 1px solid var(--gray-mid); padding: 10px 11px;}
.evg-ce .reset-btn {display: flex; align-items: center; justify-content: center; gap: 7px; width: 100%; margin-top: 8px; padding: 8px; font: inherit; font-size: 13px; cursor: pointer; background: var(--white); color: var(--ink-soft); border: 1px solid var(--gray-mid); border-radius: 6px;}
.evg-ce .reset-btn .rb-ico {display: inline-flex;}
.evg-ce .reset-btn:hover {background: var(--gray-light); color: var(--ink);}
.evg-ce.is-dark .filter-rail {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce.is-dark .rail-section {border-bottom-color: #1a2d3d;}
.evg-ce.is-dark .rail-flyout-trigger:hover,
.evg-ce.is-dark .reset-btn:hover,
.evg-ce.is-dark .rail-check:hover,
.evg-ce.is-dark .reports-btn:hover {background: #121f35;}
.evg-ce.is-dark .rail-check .count {background: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .rail-footer {border-top-color: #1a2d3d;}
.evg-ce.is-dark .reset-btn,
.evg-ce.is-dark .reports-btn {background: #0d1a2e; border-color: #1a2d3d;}
@media (max-width: 900px) {
  .evg-ce .layout {display: block; padding: 16px 14px 70px;}
  .evg-ce .filter-rail {position: static; width: auto; flex: none; max-height: none; margin-bottom: 16px;}
  .evg-ce .rail-scroll {overflow: visible;}
}
.evg-ce .summary {background: var(--white); border: 1px solid var(--gray-mid); border-radius: var(--radius); padding: 12px 16px; margin-bottom: 18px; box-shadow: var(--shadow); font-size: 13.5px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;}
.evg-ce .summary-text {flex: 1 1 auto;}
.evg-ce .summary b {color: var(--navy);}
.evg-ce .service.all-updates table {border-radius: var(--radius); overflow: hidden;}
.evg-ce.is-dark .group-by-control select {background: #0d1a2e; border-color: #1a2d3d; color: var(--ink);}
.evg-ce .search-bar {position: relative; margin-bottom: 14px;}
.evg-ce .search-input {width: 100%; box-sizing: border-box; padding: 10px 38px 10px 38px; font-size: 13.5px; font-family: inherit; color: var(--ink); background: var(--white); border: 1px solid var(--gray-mid); border-radius: var(--radius); box-shadow: var(--shadow); outline: none; transition: border-color .15s, box-shadow .15s;}
.evg-ce .search-input:focus {border-color: var(--conf-blue); box-shadow: 0 0 0 3px rgba(8,145,178,0.18), var(--shadow);}
.evg-ce .search-icon {position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--ink-soft); font-size: 15px; pointer-events: none;}
.evg-ce .search-clear {position: absolute; right: 8px; top: 50%; transform: translateY(-50%); width: 22px; height: 22px; border-radius: 50%; background: var(--gray-mid); color: var(--ink); border: none; cursor: pointer; font-size: 12px; line-height: 22px; text-align: center; padding: 0; display: none;}
.evg-ce .search-clear:hover {background: var(--orange); color: var(--white);}
.evg-ce .search-meta {margin-top: 6px; font-size: 11.5px; color: var(--ink-soft); letter-spacing: .02em; min-height: 14px;}
.evg-ce .service.hidden,
.evg-ce .list .row.hidden {display: none;}
.evg-ce .service {background: var(--white); border: 1px solid var(--gray-mid); border-left: 3px solid var(--conf-blue); border-radius: var(--radius); margin-bottom: 18px; box-shadow: var(--shadow); overflow: hidden;}
.evg-ce .service h2 {cursor: pointer; user-select: none; padding: 14px 18px; margin: 0; border-radius: 0; background: var(--gray-light); border-bottom: 1px solid transparent; transition: background .15s, box-shadow .15s;}
.evg-ce .service h2:hover {background: var(--gray-mid); box-shadow: inset 0 0 0 1px rgba(8,145,178,0.15);}
.evg-ce .service.open h2 {border-bottom-color: var(--gray-mid);}
.evg-ce .service h2 .svc-caret {display: inline-block; width: 16px; color: var(--conf-blue); transition: transform 0.15s;}
.evg-ce .service.open h2 .svc-caret {transform: rotate(90deg); color: var(--accent);}
.evg-ce .service h2 .svc-name {font-weight: 700;}
.evg-ce .service .svc-count {display: inline-block; background: var(--ink); color: var(--white); padding: 2px 9px; border-radius: 4px; font-size: 11.5px; font-weight: 700; letter-spacing: .04em; margin-left: 10px;}
.evg-ce .service .svc-stat {display: inline-block; background: var(--gray-light); color: var(--ink-soft); border: 1px solid var(--gray-mid); padding: 2px 8px; border-radius: 4px; font-size: 10.5px; font-weight: 600; letter-spacing: .02em; margin-left: 6px;}
.evg-ce .service .svc-stat[data-count='0'] {display: none;}
.evg-ce .service .svc-major-count {color: var(--ink); border-color: var(--gray); font-weight: 700;}
.evg-ce .service table {display: none;}
.evg-ce .service.open table {display: table;}
.evg-ce .lookmenu {position:absolute;right:0;top:calc(100% + 10px);z-index:60;min-width:206px;background:var(--panel);border:1px solid var(--line-2);border-radius:var(--r-panel);box-shadow:var(--sh-pop);padding:6px}
.evg-ce .lookmenu .lm-h {font-size:.6rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-3);padding:8px 10px 6px}
.evg-ce .lookitem {display:flex;align-items:center;gap:10px;width:100%;text-align:left;background:transparent;border:0;border-radius:6px;padding:8px 10px;color:var(--ink);font:inherit;font-size:.82rem;font-weight:500;cursor:pointer}
.evg-ce .lookitem:hover {background:var(--bg)}
.evg-ce .lookitem.on {background:var(--accent-soft);color:var(--accent-2)}
.evg-ce .lookitem .sw {display:flex;flex:0 0 auto;border:1px solid var(--line-2);border-radius:4px;overflow:hidden}
.evg-ce .lookitem .sw i {width:12px;height:18px;display:block}
.evg-ce .lookitem .lm-check {margin-left:auto;line-height:0;color:var(--accent);opacity:0}
.evg-ce .lookitem.on .lm-check {opacity:1}
.evg-ce .toast {position: fixed; bottom: 24px; left: 50%; transform: translateX(-50%) translateY(20px); background: var(--navy); color: var(--white); padding: 10px 18px; border-radius: 22px; font-size: 12.5px; font-weight: 600; letter-spacing: .03em; box-shadow: 0 6px 24px rgba(13,27,61,.25); opacity: 0; pointer-events: none; transition: opacity .18s, transform .18s; z-index: 200;}
.evg-ce .toast.show {opacity: 1; transform: translateX(-50%) translateY(0);}
.evg-ce .badge {display: inline-block; padding: 1px 6px; border-radius: 3px; font-size: 9px; font-weight: 700; margin: 0 3px 3px 0; letter-spacing: .03em; text-transform: uppercase; line-height: 1.55; white-space: nowrap; background: var(--gray-light); color: var(--ink-soft); border: 1px solid var(--gray-mid);}
.evg-ce .b-major {background: var(--ink); color: var(--white); border-color: var(--ink);}
.evg-ce .b-retire {background: var(--cb-orange-bg); color: var(--cb-orange); border-color: var(--cb-orange);}
.evg-ce .b-admin,
.evg-ce .b-ux,
.evg-ce .b-feat,
.evg-ce .b-update,
.evg-ce .b-plan,
.evg-ce .b-fix,
.evg-ce .b-info,
.evg-ce .b-other {background: var(--gray-light); color: var(--ink-soft); border-color: var(--gray-mid);}
.evg-ce.is-dark .planner-bucket-chip {background: rgba(249,115,22,0.10); color: var(--conf-blue); border-color: rgba(249,115,22,0.28);}
.evg-ce.is-dark .planner-detail-bucket {background: rgba(249,115,22,0.08); color: var(--conf-blue); border-color: rgba(249,115,22,0.22);}
.evg-ce .svc-tags {display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px;}
.evg-ce .svc-tag {display: inline-block; font-size: 10px; font-weight: 600; line-height: 1.4; padding: 1px 6px; border-radius: 3px; background: var(--gray-light); color: var(--ink-soft); border: 1px solid var(--gray-mid); white-space: nowrap;}
.evg-ce .svc-tags .svc-tag:first-child {font-weight: 700; color: var(--ink); border-color: var(--gray);}
.evg-ce.is-dark .svc-tag {background: #1a2d3d; color: var(--ink-soft); border-color: #243448;}
.evg-ce.is-dark .assignee-drawer {background: #0d1a2e; border-color: #1a2d3d; border-left-color: #9B3FCB;}
.evg-ce.is-dark .bucket-drawer {background: #0d1a2e; border-color: #1a2d3d; border-left-color: var(--conf-blue);}
.evg-ce.is-dark {--ink: #f0f6ff; --ink-soft: #c2d6e6; --paper: #0d1a2e; --card: #121f35; --line: #243448; --line-soft: #1a2d3d; --navy: #fb923c; --conf-blue: #f97316; --green: #10b981; --orange: #f97316; --pill-active-bg: var(--conf-blue); --pill-active-fg: #060d1c; --pill-idle-bg: #0d1a2e; --pill-idle-fg: var(--ink-soft); --pill-idle-border: #1a2d3d; --pill-hover-bg: #121f35; --pill-hover-fg: var(--ink); background: #060d1c; color: var(--ink);}
.evg-ce.is-dark .masthead {background: #0d1522;}
.evg-ce.is-dark h2 {color: #E6ECF0;}
.evg-ce.is-dark .summary {background: #0d1a2e; border: 1px solid #1a2d3d; color: var(--ink);}
.evg-ce.is-dark .summary b {color: #fb923c;}
.evg-ce.is-dark .search-input {background: #0d1a2e; border-color: #1a2d3d; color: var(--ink);}
.evg-ce.is-dark .search-input::placeholder {color: var(--ink-soft);}
.evg-ce.is-dark .search-input:focus {border-color: var(--conf-blue); box-shadow: 0 0 0 3px rgba(249,115,22,0.20);}
.evg-ce.is-dark .search-icon {color: var(--ink-soft);}
.evg-ce.is-dark .search-clear {background: #1a2d3d; color: var(--ink);}
.evg-ce.is-dark mark.hit {background: rgba(249,115,22,0.35); color: #fed7aa;}
.evg-ce.is-dark .tabs {border-bottom-color: #1a2d3d;}
.evg-ce.is-dark .tab .count {background: rgba(255,255,255,0.10); color: var(--ink);}
.evg-ce.is-dark .tab.active .count {background: rgba(8,20,27,0.22); color: #060d1c;}
.evg-ce.is-dark .service {background: transparent; border: 0; box-shadow: none;}
.evg-ce.is-dark .service h2 {background: transparent;}
.evg-ce.is-dark .service h2:hover {background: transparent; box-shadow: none;}
.evg-ce.is-dark .service.open h2 {border-bottom-color: #243448;}
.evg-ce.is-dark .service .svc-count {background: var(--conf-blue); color: #060d1c;}
.evg-ce.is-dark .service .svc-stat {background: #12203a; color: var(--ink-soft); border-color: #243448;}
.evg-ce.is-dark .service .svc-major-count {color: #e8edf5; border-color: #3a4a63;}
.evg-ce.is-dark .service .svc-reviewed-count {color: #5fae70; border-color: #5fae70;}
.evg-ce.is-dark .service .svc-tracking-count {color: #e0954a; border-color: #e0954a;}
.evg-ce.is-dark .service .svc-noaction-count {color: #5b9bd5; border-color: #5b9bd5;}
.evg-ce.is-dark th {background: #060d1c; color: #fb923c; border-bottom-color: var(--conf-blue);}
.evg-ce.is-dark th[data-sort]:hover {background: #1e293b;}
.evg-ce.is-dark td {border-bottom-color: #1a2d3d; color: var(--ink);}
.evg-ce.is-dark tr.row:hover td {background: #121f35;}
.evg-ce.is-dark tr.detail td {background: #060d1c; border-bottom-color: #1a2d3d; border-left-color: var(--accent);}
.evg-ce.is-dark tr.detail .body {color: var(--ink);}
.evg-ce.is-dark tr.detail .toolbar {color: var(--ink-soft);}
.evg-ce.is-dark .toolbar-btn {background: #0d1a2e; border-color: #1a2d3d; color: #fb923c;}
.evg-ce.is-dark .toolbar-btn:hover {background: var(--conf-blue); color: #060d1c; border-color: var(--conf-blue);}
.evg-ce.is-dark .toolbar-btn.copied {background: var(--green); border-color: var(--green); color: #060d1c;}
.evg-ce.is-dark .toolbar-btn.teams {background: var(--global-blue); border-color: var(--global-blue); color: var(--white);}
.evg-ce.is-dark .toolbar-btn.teams:hover {background: var(--conf-blue); border-color: var(--conf-blue); color: #060d1c;}
.evg-ce.is-dark .toolbar-btn.planner {background: #9B3FCB; border-color: #9B3FCB; color: var(--white);}
.evg-ce.is-dark .toolbar-btn.planner:hover {background: #B45EE0; border-color: #B45EE0; color: var(--white);}
.evg-ce.is-dark .toast {background: var(--conf-blue); color: #060d1c;}
.evg-ce.is-dark a {color: #fb923c;}
.evg-ce.is-dark .caret {color: var(--conf-blue);}
.evg-ce.is-dark tr.row.open .caret {color: var(--accent);}
.evg-ce.is-dark .badge {background: #1a2d3d; color: var(--ink-soft); border-color: #243448;}
.evg-ce.is-dark .b-major {background: #e8edf5; color: #060d1c; border-color: #e8edf5;}
.evg-ce.is-dark .b-retire {background: rgba(196,106,0,0.20); color: #f0b878; border-color: #b06412;}
.evg-ce.is-dark .b-admin,
.evg-ce.is-dark .b-ux,
.evg-ce.is-dark .b-feat,
.evg-ce.is-dark .b-update,
.evg-ce.is-dark .b-plan,
.evg-ce.is-dark .b-fix,
.evg-ce.is-dark .b-info,
.evg-ce.is-dark .b-other {background: #1a2d3d; color: var(--ink-soft); border-color: #243448;}
.evg-ce .date-input {font-family: inherit; font-size: 12.5px; padding: 5px 8px; border: 1px solid var(--gray-mid); border-radius: 4px; background: var(--white); color: var(--ink); outline: none; text-transform: none; letter-spacing: 0; font-weight: 400;}
.evg-ce .date-input:focus {border-color: var(--conf-blue); box-shadow: 0 0 0 2px rgba(8,145,178,0.18);}
.evg-ce .link-btn {background: transparent; border: none; color: var(--global-blue); font-size: 11.5px; font-weight: 600; cursor: pointer; padding: 4px 6px; font-family: inherit;}
.evg-ce .link-btn:hover {text-decoration: underline;}
.evg-ce .app-drawer {display: none; background: var(--white); border: 1px solid var(--gray-mid); border-radius: var(--radius); padding: 14px 16px; margin: 8px 0 14px; box-shadow: var(--shadow); position: relative;}
.evg-ce .app-drawer.open {display: block;}
.evg-ce .app-drawer-header {display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-soft);}
.evg-ce .app-drawer-actions {display: flex; gap: 4px;}
.evg-ce .app-drawer-header > span:first-child {display: inline-flex; align-items: center; gap: 7px; min-width: 0;}
.evg-ce .hdr-ico {display: inline-flex; align-items: center; line-height: 0; flex: none; color: var(--ink-soft); opacity: .9;}
.evg-ce .hdr-ico svg {display: block;}
.evg-ce .app-drawer-chips {display: grid; grid-template-columns: repeat(auto-fill, minmax(min(230px, 100%), 1fr)); gap: 4px 12px;}
.evg-ce .app-chip {display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-radius: 4px; cursor: pointer; font-size: 12.5px; color: var(--ink); user-select: none; transition: background .12s;}
.evg-ce .app-chip:hover {background: var(--gray-light);}
.evg-ce .app-chip input {margin: 0; cursor: pointer;}
.evg-ce .app-chip .chip-count {margin-left: auto; background: var(--gray-mid); color: var(--ink-soft); font-size: 10px; font-weight: 700; padding: 1px 7px; border-radius: 8px;}
.evg-ce .row-actions {display: inline-flex; gap: 3px; align-items: center;}
.evg-ce .row-actions button {width: 26px; height: 26px; padding: 0; border-radius: 4px; border: 1px solid var(--gray); background: transparent; color: var(--ink-soft); font-size: 13px; line-height: 1; cursor: pointer; opacity: 0.45; display: inline-flex; align-items: center; justify-content: center; transition: opacity 0.1s, background 0.1s, color 0.1s, border-color 0.1s;}
.evg-ce .row-actions button:hover {opacity: 0.75; background: var(--gray-light);}
.evg-ce #discussionBtn.drawer-open {background: #6D28D9; border-color: #6D28D9; color: var(--nav-ink);}
.evg-ce.is-dark #discussionBtn.drawer-open {background: #7C3AED; border-color: #7C3AED; color: var(--nav-ink);}
.evg-ce #exportAgendaBtn.copied {background: var(--st-reviewed); border-color: var(--st-reviewed); color: var(--nav-ink);}
.evg-ce.is-dark .assignee-chip.sp-assign.primary {border-color: #f5cb3d; box-shadow: 0 0 0 1px #f5cb3d, 0 0 0 2px rgba(245,203,61,0.4);}
.evg-ce.is-dark .sp-profile-card {background: #16232e; color: #e6eef5; border-color: #2a3b48;}
.evg-ce.is-dark .sp-pc-sub {color: #90a8bd;}
.evg-ce.is-dark .unmapped-banner {background: #2a2000; border-bottom-color: #5a4000; color: #f5c842;}
.evg-ce .new-dot {display: none; width: 8px; height: 8px; border-radius: 50%; background: var(--green); margin-left: 6px; vertical-align: middle; box-shadow: 0 0 0 2px rgba(16,185,129,0.18);}
.evg-ce.is-dark .notes-log {background: #060d1c; border-color: #1a2d3d; color: var(--ink);}
.evg-ce .mc-header {display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;}
.evg-ce.is-dark .mc-attr-label {color: var(--ink-soft);}
.evg-ce .mc-number {display: inline-flex; align-items: center; padding: 5px 12px; border-radius: 14px; border: 1px solid var(--orange); background: transparent; color: var(--orange); font-family: 'Consolas', 'SF Mono', 'Menlo', monospace; font-size: 11px; font-weight: 700; letter-spacing: .05em; user-select: all;}
.evg-ce .mc-dates {display: inline-flex; gap: 10px; font-size: 11px; color: var(--ink-soft); white-space: nowrap;}
.evg-ce .mc-dates b {font-weight: 600; color: var(--ink-2);}
.evg-ce .mc-severity {font-size: 11px; font-weight: 600; color: var(--ink-soft); letter-spacing: .03em; text-transform: capitalize;}
.evg-ce.is-dark .date-input {background: #0d1a2e; border-color: #1a2d3d; color: var(--ink); color-scheme: dark;}
.evg-ce.is-dark .state-btn {background: #0d1a2e; border-color: #1a2d3d; color: #fb923c;}
.evg-ce.is-dark .state-btn:hover {background: #121f35; border-color: var(--conf-blue);}
.evg-ce.is-dark .link-btn {color: #fb923c;}
.evg-ce.is-dark .app-drawer {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce.is-dark .app-drawer-header {color: var(--ink-soft);}
.evg-ce.is-dark .app-chip {color: var(--ink);}
.evg-ce.is-dark .app-chip:hover {background: #121f35;}
.evg-ce.is-dark .app-chip .chip-count {background: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .status-pill .pill-count {background: rgba(255,255,255,0.10); color: var(--ink);}
.evg-ce.is-dark .status-pill.active .pill-count {background: rgba(8,20,27,0.22); color: #060d1c;}
.evg-ce.is-dark .pill-sep {background: #1a2d3d;}
.evg-ce.is-dark .row-actions button {border-color: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .row-actions button:hover {background: #121f35;}
.evg-ce.is-dark .btn-review-reviewed.active {background: #5fae70; border-color: #5fae70; color: #060d1c;}
.evg-ce.is-dark .btn-review-ignored.active {background: #5b9bd5; border-color: #5b9bd5; color: #060d1c;}
.evg-ce.is-dark .btn-saved.active {background: #e0954a; border-color: #e0954a; color: #060d1c;}
.evg-ce.is-dark tr.row.is-saved .btn-saved {background: #e0954a; border-color: #e0954a; color: #060d1c;}
.evg-ce.is-dark tr.row.status-reviewed  td:first-child {box-shadow: inset 4px 0 0 0 #5fae70;}
.evg-ce.is-dark tr.row.status-tracking  td:first-child {box-shadow: inset 4px 0 0 0 #e0954a;}
.evg-ce.is-dark tr.row.status-no-action td:first-child {box-shadow: inset 4px 0 0 0 #5b9bd5;}
.evg-ce.is-dark .notes-block {background: #060d1c; border-color: #1a2d3d; border-left-color: var(--conf-blue);}
.evg-ce.is-dark .notes-input {background: #060d1c; border-color: #1a2d3d; color: var(--ink);}
.evg-ce.is-dark .notes-input:focus {background: #060d1c; border-color: var(--conf-blue);}
.evg-ce.is-dark .new-dot {box-shadow: 0 0 0 2px rgba(16,185,129,0.30);}
.evg-ce.is-dark .mc-number {background: transparent; color: #fb923c; border-color: #fb923c;}
.evg-ce.is-dark .mc-copy-btn {background: var(--conf-blue); border-color: var(--conf-blue); color: #060d1c;}
.evg-ce.is-dark .mc-copy-btn:hover {background: #fb923c; border-color: #fb923c; color: #060d1c;}
.evg-ce.is-dark .toolbar-btn.admin {background: #0891b2; border-color: #0891b2; color: #060d1c;}
.evg-ce.is-dark .toolbar-btn.admin:hover {background: #fb923c; border-color: #fb923c; color: #060d1c;}
.evg-ce.is-dark .mc-severity {color: var(--ink-soft);}
.evg-ce.is-dark .planner-pill.p-not-started {background: #1a2d3d; color: var(--ink-soft); border-color: #243448;}
.evg-ce.is-dark .planner-pill.p-in-progress {background: #9B3FCB; color: var(--white);}
.evg-ce.is-dark .planner-pill.p-complete {background: var(--green); color: var(--white);}
.evg-ce.is-dark .planner-pill.p-unknown {background: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .for-discussion-pill {background: #7C3AED; color: var(--white);}
.evg-ce.is-dark .share-item.is-on svg,
.evg-ce.is-dark .share-item.is-on span {color: #a78bfa;}
.evg-ce.is-dark .assignee-chip {background: #9B3FCB; color: var(--white); border-color: #0d1a2e; box-shadow: 0 0 0 1px rgba(155,63,203,0.35);}
.evg-ce.is-dark .planner-detail {background: #060d1c; border-color: #1a2d3d; border-left-color: #9B3FCB;}
.evg-ce.is-dark .planner-detail-label {color: #B45EE0;}
.evg-ce.is-dark .planner-status-pill.p-not-started {background: #1a2d3d; color: var(--ink-soft); border-color: #243448;}
.evg-ce.is-dark .planner-status-pill.p-in-progress {background: #9B3FCB; color: var(--white);}
.evg-ce.is-dark .planner-status-pill.p-complete {background: var(--green); color: var(--white);}
.evg-ce.is-dark .planner-status-pill.p-unknown {background: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .planner-detail-people {color: var(--ink);}
.evg-ce.is-dark .planner-detail-people em {color: var(--ink-soft);}
.evg-ce.is-dark .dashboard-btn {background: var(--pill-idle-bg); color: var(--ink); border-color: var(--pill-idle-border);}
.evg-ce.is-dark .dashboard-btn:hover {background: var(--pill-hover-bg); border-color: var(--conf-blue); color: var(--ink);}
.evg-ce.is-dark .dashboard-drawer {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce.is-dark .tile {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce.is-dark .tile-title,
.evg-ce.is-dark .tile-subtitle {color: var(--ink-soft);}
.evg-ce.is-dark .bar-track {background: #1a2d3d;}
.evg-ce.is-dark .bar-row .bar-value {color: var(--ink);}
.evg-ce.is-dark .kpi-block {background: #1a2d3d;}
.evg-ce.is-dark .kpi-block.major {background: rgba(249,115,22,0.12); border-left-color: var(--orange);}
.evg-ce.is-dark .kpi-block.normal {background: rgba(8,145,178,0.12); border-left-color: var(--conf-blue);}
.evg-ce.is-dark .kpi-block.clickable.active {box-shadow: 0 0 0 2px var(--orange);}
.evg-ce.is-dark .kpi-num {color: var(--ink);}
.evg-ce .gear-btn {background: transparent; border: 1px solid var(--gray-mid); border-radius: 14px; padding: 3px 10px; color: var(--ink-soft); cursor: pointer; font-family: inherit; font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; transition: background .12s, color .12s, border-color .12s;}
.evg-ce .gear-btn:hover {background: var(--gray-light); color: var(--navy); border-color: var(--conf-blue);}
.evg-ce .gear-btn.open {background: var(--conf-blue); color: var(--navy); border-color: var(--conf-blue);}
.evg-ce.is-dark .gear-btn {background: transparent; border-color: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .gear-btn:hover {background: #121f35; color: var(--ink); border-color: var(--conf-blue);}
.evg-ce.is-dark .gear-btn.open {background: var(--conf-blue); color: #060d1c; border-color: var(--conf-blue);}
.evg-ce.is-dark .tile-drawer {background: #060d1c; border-color: #1a2d3d;}
.evg-ce.is-dark .tile-drawer-group-label {color: var(--ink-soft);}
.evg-ce.is-dark .gear-panel {background: #121f35;}
.evg-ce.is-dark .gear-panel h2 {color: #f0f6ff;}
.evg-ce.is-dark .gear-panel .gear-hint {color: var(--ink-soft);}
.evg-ce.is-dark .gear-chip {background: #0d1a2e; border-color: #1a2d3d; color: var(--ink);}
.evg-ce.is-dark .gear-btn-primary {background: var(--accent); color: var(--nav-ink); border-color: var(--accent);}
.evg-ce.is-dark .gear-btn-secondary {color: var(--ink-soft); border-color: #1a2d3d;}
.evg-ce .filter-label {display: inline-flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 700; letter-spacing: .03em; color: var(--ink-soft); text-transform: uppercase;}
.evg-ce.is-dark .filter-bar .date-input {background: #0d1a2e; border-color: #1a2d3d; color: var(--ink);}
.evg-ce.is-dark .filter-bar .link-btn {color: var(--conf-blue);}
.evg-ce.is-dark .filter-bar .link-btn:hover {background: #1a2d3d; border-color: #243448;}
.evg-ce.is-dark .sp-loading {background: #1a2d3d; color: var(--ink-soft);}
.evg-ce.is-dark .sp-ok {background: rgba(16,185,129,.16); color: #6ee7b7; border-color: var(--green);}
.evg-ce.is-dark .sp-error {background: rgba(249,115,22,.18); color: #fdba74; border-color: var(--orange);}
.evg-ce .pe-footer {margin: 32px auto 16px; padding: 12px 24px; text-align: center; font-size: 11.5px; color: var(--ink-soft); border-top: 1px solid var(--border); max-width: 1400px;}
.evg-ce .pe-footer a {color: var(--ink-soft); text-decoration: none;}
.evg-ce .pe-footer a:hover {text-decoration: underline;}
.evg-ce.is-dark .pe-footer {border-top-color: #1a2d3d;}
.evg-ce.is-dark .meta-evergreen {color: var(--conf-blue);}
@keyframes evg-conn-pulse {0%, 100% { opacity: 1; } 50% { opacity: 0.4; }}
.evg-ce.is-dark .conn-toggle {background: #1a2d3d; border-color: #243448; color: var(--ink-soft);}
.evg-ce.is-dark .conn-toggle.is-on {border-color: rgba(16,185,129,.45); background: rgba(16,185,129,.1); color: #6ee7b7;}
.evg-ce.is-dark .conn-toggle.is-error {border-color: rgba(239,68,68,.45); background: rgba(239,68,68,.1); color: #fca5a5;}
.evg-ce.is-dark .conn-track {background: #2a3f52;}
.evg-ce.is-dark .conn-track::after {background: #8ba8be;}
.evg-ce.is-dark .conn-toggle.is-on .conn-track {background: var(--green);}
.evg-ce.is-dark .conn-toggle.is-on .conn-track::after {background: #fff;}
.evg-ce.is-dark .news-copy {background: #0d1a2e; border-color: #1a2d3d; color: #8aabb8;}
.evg-ce.is-dark .news-copy:hover {background: var(--conf-blue); border-color: var(--conf-blue); color: #060d1c;}
.evg-ce.is-dark .news-copy.copied {background: var(--green); border-color: var(--green); color: #060d1c;}
.evg-ce.is-dark .news-panel {background: #0a1628; border-left-color: #1a2d3d; box-shadow: -3px 0 12px rgba(0,0,0,.35);}
.evg-ce.is-dark .news-panel-header {background: #0a1628; border-bottom-color: #1a2d3d;}
.evg-ce.is-dark .news-panel-title {color: #e6ecf0;}
.evg-ce.is-dark .news-filter-btn {color: #8aabb8;}
.evg-ce.is-dark .news-filter-btn:hover {background: #1a2d3d; color: #e6ecf0;}
.evg-ce.is-dark .news-panel-close {color: #8aabb8;}
.evg-ce.is-dark .news-panel-close:hover {background: #1a2d3d; color: #e6ecf0;}
.evg-ce.is-dark .news-filter-drop {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce.is-dark .news-search {background: #1a2d3d; border-color: #243448; color: var(--ink);}
.evg-ce.is-dark .news-search:focus {border-color: var(--conf-blue);}
.evg-ce.is-dark .news-filter-row button {background: #1a2d3d; border-color: #243448; color: #e6ecf0;}
.evg-ce.is-dark .news-filter-row button:hover {background: var(--conf-blue); border-color: var(--conf-blue); color: var(--nav-ink);}
.evg-ce.is-dark .news-src-pill {background: #1a2d3d; border-color: #243448; color: #8aabb8;}
.evg-ce.is-dark .news-src-pill.active {background: var(--global-blue); color: var(--nav-ink); border-color: var(--global-blue);}
.evg-ce.is-dark .news-copy {background: #0d1a2e; border-color: #1a2d3d; color: #8aabb8;}
.evg-ce.is-dark .news-copy:hover {background: var(--conf-blue); border-color: var(--conf-blue); color: #060d1c;}
.evg-ce.is-dark .news-copy.copied {background: var(--green); border-color: var(--green); color: #060d1c;}
.evg-ce.is-dark .news-card {background: #0d1a2e; border-color: #1a2d3d;}
.evg-ce.is-dark .news-card.news-major {background: rgba(180,83,9,.10); border-left-color: var(--orange);}
.evg-ce.is-dark .news-source {background: var(--global-blue);}
.evg-ce.is-dark .news-card a {color: #7dd3fc;}
.evg-ce.is-dark .news-summary {color: var(--ink);}
.evg-ce .mast-ico {display:none;flex-shrink:0;color:#34c178}
.evg-ce .mast-ico svg {display:block;width:20px;height:20px}
@media (max-width:640px) {
  .evg-ce .masthead-inner {padding:8px 12px;gap:8px;min-width:0;flex-wrap:wrap;height:auto;row-gap:4px}
  .evg-ce .mast-mark {min-width:0;gap:6px;order:1}
  .evg-ce .brand-logo {display:none}
  .evg-ce .mast-logo-sm {display:inline-flex}
  .evg-ce .mast-right {order:2;flex:1 1 auto;flex-basis:auto;min-width:0;margin:0;justify-content:center;gap:0}
  .evg-ce .mast-controls {order:3;margin-left:0}
  .evg-ce .mast-search {order:4;flex-basis:100%;justify-content:stretch}
  .evg-ce .mast-search .search-bar {max-width:none}
  .evg-ce .mast-search .search-meta {position:static;margin-top:3px}
  .evg-ce .mast-name,
.evg-ce .mast-sub {display:none}
  .evg-ce .mast-mark .pulse {display:none}
  .evg-ce .mast-ico {display:block}
  .evg-ce .mast-product {gap:6px}
  .evg-ce .mast-trigger {border:1px solid color-mix(in srgb, var(--nav-ink) 28%, transparent);border-radius:8px;padding:5px 8px;gap:7px;margin:0;background:color-mix(in srgb, var(--nav-ink) 6%, transparent)}
  .evg-ce .mast-right {order:2;flex:1 1 auto;min-width:0;display:flex;margin:0;justify-content:center;gap:0}
  .evg-ce .byline {justify-content:center;flex-wrap:nowrap;min-width:0}
  .evg-ce .company {font-size:.72rem;font-weight:500;letter-spacing:.02em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .evg-ce .mast-product,
.evg-ce .gear-wrap {position:static}
  .evg-ce .gear-menu,
.evg-ce .lookmenu {top:calc(100% + 4px);left:12px;right:12px;width:auto;min-width:0;max-width:none;max-height:calc(100vh - 100% - 16px);overflow-y:auto}
  .evg-ce .gear-menu {z-index:61}
}
.evg-ce .service {background: transparent; border: 0; border-left: 0; border-radius: 0; box-shadow: none; overflow: visible; margin-bottom: 18px;}
.evg-ce .service h2 {display: flex; align-items: center; gap: 8px; background: transparent; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; padding: 2px 3px 7px; margin: 0 0 11px; font-size: 13px; font-weight: 600; transition: none;}
.evg-ce .service h2:hover {background: transparent; box-shadow: none;}
.evg-ce .service.open h2 {border-bottom-color: var(--line);}
.evg-ce .service h2 .svc-caret {width: auto; color: var(--ink-3);}
.evg-ce .service h2 .svc-name {font-weight: 600;}
.evg-ce .service .svc-count {background: var(--badge); color: var(--badge-ink); border-radius: var(--r-pill); padding: 2px 9px; font: 500 11px var(--mono); letter-spacing: 0; margin-left: 8px; margin-right: auto;}
.evg-ce .service .svc-stat {background: var(--card); color: var(--ink-2); border: 1px solid var(--line-2); border-radius: 4px; padding: 2px 7px; font-size: 10.5px; font-weight: 600; margin-left: 6px;}
.evg-ce .service .svc-major-count {color: var(--ink); border-color: var(--line-2); font-weight: 700;}
.evg-ce .list {display: none; flex-direction: column; gap: 8px;}
.evg-ce .service.open .list {display: flex;}
.evg-ce .service table,
.evg-ce .service.open table {display: none;}
.evg-ce .list .row {display: grid; grid-template-columns: 3px 1fr auto; gap: 0 14px; align-items: center; background: var(--card); border: 1px solid var(--line); border-radius: var(--r-card); padding: 10px 12px; box-shadow: var(--sh-sm); cursor: pointer; transition: border-color .12s, box-shadow .12s;}
.evg-ce .list .row:hover {border-color: var(--accent-line); box-shadow: 0 3px 12px rgba(17,24,39,.10);}
.evg-ce .row-stripe {align-self: stretch; border-radius: 3px; background: var(--st-none);}
.evg-ce[data-theme="dark"] .row-stripe,
.evg-ce[data-theme="terminal"] .row-stripe,
.evg-ce[data-theme="vaporwave"] .row-stripe {background: transparent;}
.evg-ce .row-main {min-width: 0;}
.evg-ce .row-headline {display: flex; align-items: center; gap: 8px; min-width: 0;}
.evg-ce .row-headline .mc-id {font-family: var(--mono); font-size: 11.5px; color: var(--ink-3); flex: 0 0 auto;}
.evg-ce .row-title {font-weight: 600; font-size: 13.5px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;}
.evg-ce .row-sub {display: flex; align-items: flex-end; gap: 8px; margin-top: 4px; font-size: 11.5px; color: var(--ink-2); overflow: hidden; white-space: nowrap;}
.evg-ce .row-sub .row-date {color: var(--ink-3); flex: 0 0 auto;}
.evg-ce .row-sub .row-date .rd-sep {margin: 0 4px; opacity: .6;}
.evg-ce .row-sub .svc-tags {display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden;}
.evg-ce .row-sub .row-badges {display: inline-flex; align-items: center; gap: 5px; flex: 0 0 auto;}
.evg-ce .row-side {display: flex; align-items: center; gap: 8px; flex: 0 0 auto;}
.evg-ce .row-side .row-actions {display: inline-flex; gap: 3px; margin: 0;}
@media (max-width: 560px) {
  .evg-ce .list .row {grid-template-columns: 3px 1fr auto; grid-template-areas: "stripe headline headline" "stripe sub side"; row-gap: 7px; align-items: center;}
  .evg-ce .list .row > .row-stripe {grid-area: stripe;}
  .evg-ce .list .row > .row-main {display: contents;}
  .evg-ce .list .row > .row-main > .row-headline {grid-area: headline;}
  .evg-ce .list .row > .row-main > .row-sub {grid-area: sub;}
  .evg-ce .list .row > .row-side {grid-area: side; align-self: end;}
}
.evg-ce .new-dot {display: none;}
.evg-ce .row.is-new .new-dot,
.evg-ce .is-new .new-dot {display: inline-block;}
.evg-ce .kebab-btn {width: 28px; height: 28px; display: grid; place-items: center; border-radius: 6px; border: 1px solid transparent; background: transparent; color: var(--ink-3); cursor: pointer; line-height: 0;}
.evg-ce .kebab-btn:hover {background: var(--bg, var(--gray-light)); color: var(--ink); border-color: var(--line-2);}
.evg-ce .detail {display: none;}
.evg-ce #mcDrawer .detail {display: block;}
.evg-ce #mcDrawer .detail .body {line-height: 1.55; color: var(--ink); font-size: 13.5px; overflow-wrap: anywhere; word-break: break-word;}
.evg-ce #mcDrawer .detail .body img {max-width: 100%; height: auto;}
.evg-ce #mcDrawer .detail .body table,
.evg-ce #mcDrawer .detail .body pre {display: block; max-width: 100%; overflow-x: auto;}
.evg-ce .mc-scrim {position: fixed; inset: var(--mast-h) 0 0 0; background: rgba(17,20,28,.42); opacity: 0; visibility: hidden; transition: opacity .16s ease; z-index: 150;}
.evg-ce .mc-scrim.open {opacity: 1; visibility: visible;}
.evg-ce .mc-drawer {position: fixed; top: var(--mast-h); right: 0; height: calc(100% - var(--mast-h)); width: min(920px, 96vw); background: var(--card); box-shadow: var(--sh-pop); transform: translateX(100%); transition: transform .2s ease; z-index: 151; display: flex; flex-direction: column;}
.evg-ce .mc-drawer.open {transform: translateX(0);}
.evg-ce .mc-drawer-head {display: flex; align-items: flex-start; gap: 10px; padding: 16px 18px 13px; border-bottom: 1px solid var(--line);}
.evg-ce .mcd-h {flex: 1 1 auto; min-width: 0;}
.evg-ce .mcd-id {font-family: var(--mono); font-size: 11px; color: var(--ink-3);}
.evg-ce .mcd-title {margin: 3px 0 0; font-size: 15.5px; font-weight: 700; line-height: 1.3; color: var(--ink);}
.evg-ce .mcd-kebab,
.evg-ce .mcd-close {width: 32px; height: 32px; flex: 0 0 auto; border-radius: 7px; border: 1px solid var(--line-2); background: var(--card); color: var(--ink-2); display: grid; place-items: center; line-height: 0; cursor: pointer;}
.evg-ce .mcd-kebab:hover,
.evg-ce .mcd-close:hover {background: var(--gray-light); color: var(--ink);}
.evg-ce .mc-drawer-body {overflow-y: auto; padding: 16px 18px 28px;}
.evg-ce .mc-drawer-body .mc-header {display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 14px;}
@media (max-width: 560px) {
  .evg-ce .mc-drawer {width: 100%; top: var(--mast-h); height: calc(100% - var(--mast-h));}
  .evg-ce .mc-scrim {inset: var(--mast-h) 0 0 0;}
}
.evg-ce[data-theme="vaporwave"] .list .row,
.evg-ce[data-theme="vaporwave"] .mc-drawer,
.evg-ce[data-theme="vaporwave"] .filter-rail .drawer,
.evg-ce[data-theme="vaporwave"] .summary,
.evg-ce[data-theme="vaporwave"] .dashboard-drawer,
.evg-ce[data-theme="vaporwave"] .kmenu,
.evg-ce[data-theme="vaporwave"] #shareMenu {background: rgba(37,23,72,.80); -webkit-backdrop-filter: blur(7px); backdrop-filter: blur(7px);}
.evg-ce[data-theme="vaporwave"] .list .row:hover {background: rgba(52,32,96,.88); border-color: color-mix(in srgb, var(--accent) 45%, transparent);}
.evg-ce[data-theme="glass"] .list .row,
.evg-ce[data-theme="glass"] .mc-drawer,
.evg-ce[data-theme="glass"] .filter-rail .drawer,
.evg-ce[data-theme="glass"] .summary,
.evg-ce[data-theme="glass"] .dashboard-drawer,
.evg-ce[data-theme="glass"] .kmenu,
.evg-ce[data-theme="glass"] #shareMenu {-webkit-backdrop-filter: blur(16px) saturate(1.5); backdrop-filter: blur(16px) saturate(1.5);}
.evg-ce[data-theme="glass"] .mc-drawer,
.evg-ce[data-theme="glass"] .summary,
.evg-ce[data-theme="glass"] .filter-rail .drawer,
.evg-ce[data-theme="glass"] .dashboard-drawer,
.evg-ce[data-theme="glass"] .kmenu,
.evg-ce[data-theme="glass"] #shareMenu {background: rgba(255,255,255,.92);}
.evg-ce[data-theme="vaporwave"] .rail-notch {background: rgba(37,23,72,.80); border-color: color-mix(in srgb, var(--accent) 30%, transparent);}
.evg-ce[data-theme="glass"] .rail-notch {background: rgba(255,255,255,.9);}
.evg-ce .rail-chrome {display: flex; align-items: center; gap: 6px; padding: 8px 10px 2px;}
.evg-ce .rail-chrome .rc-title {flex: 1 1 auto; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--ink-soft);}
.evg-ce .rail-collapse-btn {width: 26px; height: 26px; flex: none; display: grid; place-items: center; border: 1px solid var(--line-2, var(--gray-mid)); background: var(--card, var(--white)); color: var(--ink-soft); border-radius: 6px; cursor: pointer; line-height: 0;}
.evg-ce .rail-collapse-btn:hover {background: var(--gray-light); color: var(--ink);}
.evg-ce .rail-flyout-trigger .rt-ico {display: inline-flex; align-items: center; flex: none; line-height: 0; color: var(--ink-soft);}
.evg-ce .filter-fab {display: none;}
.evg-ce .rail-scrim {display: none;}
.evg-ce .rail-flyout-trigger .rt-val {margin-left: auto; margin-right: 8px; font-size: 11.5px; color: var(--ink-soft); font-weight: 600;}
.evg-ce .filter-rail.rail-collapsed .rail-flyout-trigger .rt-val {display: none;}
.evg-ce .view-opts {display: flex; flex-direction: column; padding: 4px;}
.evg-ce .view-opt {display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; background: none; border: 0; border-radius: 6px; padding: 8px 9px; font: inherit; font-size: 13px; color: var(--ink); cursor: pointer;}
.evg-ce .view-opt:hover {background: var(--gray-light);}
.evg-ce .view-opt .vo-radio {width: 15px; height: 15px; flex: none; border: 1.5px solid var(--line-2, var(--gray-mid)); border-radius: 50%; display: grid; place-items: center;}
.evg-ce .view-opt.on .vo-radio {border-color: var(--accent);}
.evg-ce .view-opt.on .vo-radio::after {content: ''; width: 7px; height: 7px; border-radius: 50%; background: var(--accent);}
.evg-ce .view-opt.on {font-weight: 600;}
.evg-ce.is-dark .assignee-order-opts {border-top-color: #1a2d3d;}
.evg-ce .filter-rail.rail-collapsed .rail-chrome {justify-content: center; padding: 8px 0 2px;}
.evg-ce .filter-rail.rail-collapsed .rail-chrome .rc-title {display: none;}
.evg-ce .filter-rail.rail-collapsed .rail-collapse-btn {transform: rotate(180deg);}
.evg-ce .filter-rail.rail-collapsed #searchBar,
.evg-ce .filter-rail.rail-collapsed #searchMeta,
.evg-ce .filter-rail.rail-collapsed .rail-flyout-trigger > span:not(.rt-ico),
.evg-ce .filter-rail.rail-collapsed .rail-flyout-trigger .caret-btn {display: none;}
.evg-ce .filter-rail.rail-collapsed .rail-section {padding: 5px 8px; border-bottom: 0;}
.evg-ce .filter-rail.rail-collapsed .rail-flyout-trigger {justify-content: center; padding: 10px 0;}
.evg-ce .filter-rail.rail-collapsed .rail-flyout-trigger .rt-ico {display: inline-flex;}
.evg-ce .filter-rail.rail-collapsed .rail-footer {padding: 8px;}
.evg-ce .filter-rail.rail-collapsed .reset-btn {justify-content: center; padding: 9px 0; margin-top: 0;}
.evg-ce .filter-rail.rail-collapsed .reset-btn .rb-text {display: none;}
@media (min-width: 901px) {
  .evg-ce .filter-rail.rail-collapsed {flex-basis: 58px; width: 58px;}
}
@media (max-width: 900px) {
  .evg-ce .filter-fab {display: inline-flex; align-items: center; gap: 8px; position: fixed; right: 16px; bottom: 18px; z-index: 142; background: var(--accent); color: var(--accent-ink, #fff); border: 0; border-radius: var(--r-pill); padding: 12px 18px; box-shadow: var(--sh-pop); font: 600 14px var(--font); cursor: pointer;}
  .evg-ce .filter-fab:active {transform: translateY(1px);}
  .evg-ce .filter-fab .ff-n {display: none; min-width: 20px; height: 20px; border-radius: var(--r-pill); background: var(--accent-ink, #fff); color: var(--accent); font-size: 11px; font-weight: 700; align-items: center; justify-content: center; padding: 0 6px;}
  .evg-ce .filter-fab.has-n .ff-n {display: inline-flex;}
  .evg-ce .layout .filter-rail {position: fixed; top: var(--mast-h); left: calc(-1 * min(86vw, 322px) - 4px); height: auto; max-height: calc(100% - var(--mast-h)); overflow-y: auto; width: min(86vw, 322px); margin: 0; border-radius: 0 0 var(--r-panel) 0; transition: left .2s ease; z-index: 143;}
  .evg-ce .layout .filter-rail.rail-open {left: 0; box-shadow: var(--sh-pop);}
  .evg-ce .rail-scrim.open {display: block; position: fixed; inset: var(--mast-h) 0 0 0; background: rgba(17,20,28,.42); z-index: 142;}
  .evg-ce .layout .filter-rail.rail-collapsed {width: 60px;}
}
`;
