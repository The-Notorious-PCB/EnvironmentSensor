export type LiveTab = "charts" | "suit";

export interface ViewTabsProps {
  value: LiveTab;
  onChange: (tab: LiveTab) => void;
  /** Name of the suit tab; "Replay suit" for a recorded session. */
  suitLabel?: string;
}

/** Switches a live view between its charts and the suit drawing. */
export function ViewTabs({ value, onChange, suitLabel = "View suit" }: ViewTabsProps) {
  const tabs: [LiveTab, string][] = [
    ["charts", "Charts"],
    ["suit", suitLabel],
  ];
  return (
    <div className="view-tabs" role="group" aria-label="View">
      {tabs.map(([tab, label]) => (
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
