export type LiveTab = "charts" | "suit";

const TABS: [LiveTab, string][] = [
  ["charts", "Charts"],
  ["suit", "View suit"],
];

export interface ViewTabsProps {
  value: LiveTab;
  onChange: (tab: LiveTab) => void;
}

/** Switches a live view between its charts and the suit drawing. */
export function ViewTabs({ value, onChange }: ViewTabsProps) {
  return (
    <div className="view-tabs" role="group" aria-label="Live view">
      {TABS.map(([tab, label]) => (
        <button
          key={tab}
          type="button"
          className={tab === value ? "view-tab view-tab-active" : "view-tab"}
          aria-pressed={tab === value}
          onClick={() => onChange(tab)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
