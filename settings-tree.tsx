import * as React from "react";
import { useEffect, useState } from "react";
import { ChevronRight, CornerDownRight, Search, Sparkles, X } from "lucide-react";
import { cn, AiIcon, Button } from "../lyra-ui/src";

/* ── Settings tree navigation (proto/settings-tree) ──
 * One node per thing an admin configures: channels, every agent app
 * (in the agent's own order), each app's real tabs as children, and an
 * "Other" bucket. Search matches node names AND the settings inside
 * each node, so typing "ringtone" finds Settings › Login & Voice
 * Preferences directly. */

export interface TreeNode {
  id: string;
  label: string;
  children?: TreeNode[];
  /** Setting names inside this node — what search matches on. */
  settings?: string[];
  /** Dimmed: the app is off, or the tab is hidden from agents. */
  off?: boolean;
  /** Small trailing label, e.g. "Always on". */
  meta?: string;
  /** AI-guided setup: AI changed something here, or needs a decision. */
  ai?: "changed" | "decide";
}

export interface TreeGroup {
  label: string;
  nodes: TreeNode[];
}

function matches(text: string, q: string) {
  return text.toLowerCase().includes(q);
}

/** Every node id from the root down to `id`, so the path can be expanded. */
function pathTo(nodes: TreeNode[], id: string, trail: string[] = []): string[] | null {
  for (const n of nodes) {
    if (n.id === id) return [...trail, n.id];
    if (n.children) {
      const found = pathTo(n.children, id, [...trail, n.id]);
      if (found) return found;
    }
  }
  return null;
}

function TreeRow({
  node,
  depth,
  selectedId,
  expanded,
  onToggle,
  onSelect,
  query,
  aiOnly,
}: {
  node: TreeNode;
  depth: number;
  selectedId: string;
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onSelect: (id: string, setting?: string) => void;
  query: string;
  aiOnly?: boolean;
}) {
  const q = query.trim().toLowerCase();
  const settingHits = q ? (node.settings ?? []).filter((s) => matches(s, q)) : [];
  const childRows = (node.children ?? [])
    .map((c) => ({ c, visible: (!q || subtreeMatches(c, q)) && (!aiOnly || subtreeHasAi(c)) }))
    .filter((x) => x.visible)
    .map((x) => x.c);
  const hasChildren = (node.children?.length ?? 0) > 0;
  const isOpen = q || aiOnly ? childRows.length > 0 : expanded.has(node.id);
  const selected = node.id === selectedId;

  return (
    <li role="treeitem" aria-expanded={hasChildren ? isOpen : undefined} aria-selected={selected}>
      <div
        className={cn(
          "group relative flex h-8 items-center gap-1 rounded-lyra-sm pr-2 transition-colors",
          selected ? "bg-lyra-bg-active-moderate" : "hover:bg-lyra-state-hover"
        )}
        style={{ paddingLeft: 6 + depth * 14 }}
      >
        {selected && (
          <span aria-hidden="true" className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-lyra-border-active" />
        )}
        {hasChildren ? (
          <button
            type="button"
            aria-label={isOpen ? `Collapse ${node.label}` : `Expand ${node.label}`}
            onClick={() => onToggle(node.id)}
            className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-lyra-xs text-lyra-fg-secondary hover:bg-lyra-state-hover"
          >
            <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", isOpen && "rotate-90")} strokeWidth={2} />
          </button>
        ) : (
          <span className="w-5 flex-shrink-0" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          className={cn(
            "flex min-w-0 flex-1 items-center gap-2 text-left text-[13px] leading-5 focus-visible:outline-none",
            selected ? "font-semibold text-lyra-fg-active-strong" : "text-lyra-fg-default",
            node.off && !selected && "text-lyra-fg-disabled"
          )}
        >
          <span className="truncate">{node.label}</span>
          {node.ai === "changed" && <Sparkles className="h-3.5 w-3.5 flex-shrink-0 text-lyra-fg-active-strong" strokeWidth={2} aria-label="Changed by AI" />}
          {node.ai === "decide" && (
            <span className="flex-shrink-0 rounded-full bg-lyra-status-warning-subtle px-1.5 text-[10px] font-medium text-lyra-status-warning-strong">Decide</span>
          )}
          {node.off && <span className="flex-shrink-0 text-[10px] font-medium uppercase tracking-wide text-lyra-fg-disabled">Off</span>}
          {node.meta && !node.off && (
            <span className="ml-auto flex-shrink-0 text-[10px] text-lyra-fg-disabled">{node.meta}</span>
          )}
        </button>
      </div>
      {settingHits.length > 0 && (
        <ul className="m-0 list-none p-0">
          {settingHits.map((s) => (
            <li key={s}>
              <button
                type="button"
                onClick={() => onSelect(node.id, s)}
                className="flex h-7 w-full items-center gap-1.5 rounded-lyra-sm pr-2 text-left text-[12px] text-lyra-fg-secondary hover:bg-lyra-state-hover hover:text-lyra-fg-default"
                style={{ paddingLeft: 32 + depth * 14 }}
              >
                <CornerDownRight className="h-3 w-3 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{highlight(s, q)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {isOpen && childRows.length > 0 && (
        <ul role="group" className="m-0 list-none p-0">
          {childRows.map((c) => (
            <TreeRow
              key={c.id}
              node={c}
              depth={depth + 1}
              selectedId={selectedId}
              expanded={expanded}
              onToggle={onToggle}
              onSelect={onSelect}
              query={query}
              aiOnly={aiOnly}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function subtreeHasAi(node: TreeNode): boolean {
  return !!node.ai || (node.children ?? []).some(subtreeHasAi);
}

function subtreeMatches(node: TreeNode, q: string): boolean {
  if (matches(node.label, q)) return true;
  if ((node.settings ?? []).some((s) => matches(s, q))) return true;
  return (node.children ?? []).some((c) => subtreeMatches(c, q));
}

function highlight(text: string, q: string) {
  const i = text.toLowerCase().indexOf(q);
  if (!q || i < 0) return text;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-[2px] bg-lyra-accent-pink-soft px-0.5 text-inherit">{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

export function SettingsTree({
  groups,
  selectedId,
  onSelect,
}: {
  groups: TreeGroup[];
  selectedId: string;
  onSelect: (id: string, setting?: string) => void;
}) {
  const [query, setQuery] = useState("");
  const all = groups.flatMap((g) => g.nodes);
  const anyAi = all.some(subtreeHasAi);
  const [aiOnlyState, setAiOnly] = useState(false);
  const aiOnly = anyAi && aiOnlyState;
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(pathTo(all, selectedId) ?? []));

  // Keep the selected node's ancestors open when selection changes from outside (AI, review jumps).
  useEffect(() => {
    const path = pathTo(all, selectedId);
    if (!path) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      path.slice(0, -1).forEach((id) => next.add(id));
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const q = query.trim().toLowerCase();
  const visibleGroups = groups
    .map((g) => ({ ...g, nodes: g.nodes.filter((n) => (!q || subtreeMatches(n, q)) && (!aiOnly || subtreeHasAi(n))) }))
    .filter((g) => g.nodes.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="sticky top-0 z-[1] bg-lyra-bg-surface-base pb-1">
        <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-lyra-fg-secondary" strokeWidth={2} aria-hidden="true" />
        <input
          id="settings-tree-search"
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search apps and settings"
          aria-label="Search apps and settings"
          className="h-8 w-full rounded-lyra-sm border border-lyra-border-default bg-lyra-bg-control pl-8 pr-7 text-[13px] text-lyra-fg-default placeholder:text-lyra-fg-disabled focus:border-lyra-border-active focus:outline-none"
        />
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-lyra-xs text-lyra-fg-secondary hover:bg-lyra-state-hover"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2} />
          </button>
        )}
        </div>
        {anyAi && (
          <button
            type="button"
            aria-pressed={aiOnly}
            onClick={() => setAiOnly((v) => !v)}
            className={cn(
              "mt-2 inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] transition-colors",
              aiOnly
                ? "border-lyra-border-active bg-lyra-bg-active-subtle font-medium text-lyra-fg-active-strong"
                : "border-lyra-border-default text-lyra-fg-secondary hover:bg-lyra-state-hover"
            )}
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            AI changes only
          </button>
        )}
      </div>

      <nav aria-label="Desktop profile settings">
        {visibleGroups.length === 0 && (
          <p className="px-2 py-3 text-[12px] text-lyra-fg-secondary">Nothing matches "{query}".</p>
        )}
        {visibleGroups.map((g, gi) => (
          <div key={g.label || gi} className="mb-3">
            {g.label && (
              <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-lyra-fg-secondary">{g.label}</div>
            )}
            <ul role="tree" aria-label={g.label || "Other"} className="m-0 flex list-none flex-col gap-px p-0">
              {g.nodes.map((n) => (
                <TreeRow
                  key={n.id}
                  node={n}
                  depth={0}
                  selectedId={selectedId}
                  expanded={expanded}
                  onToggle={toggle}
                  onSelect={onSelect}
                  query={query}
                  aiOnly={aiOnly}
                />
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  );
}

/* ── AI assist ──
 * Scripted for the POC: the page supplies `propose`, which reads the
 * request and returns concrete changes it can make. Nothing changes
 * until the admin reviews the list and applies it. */

export interface Proposal {
  id: string;
  label: string;
  nodeId: string;
  apply: () => void;
}

const EXAMPLES = [
  "Set up for new hires",
  "Digital-only agents: turn off outbound calling and voice tabs",
  "Hide Report Issue and Information",
];

export function AiAssistPanel({
  propose,
  onApplied,
}: {
  propose: (text: string) => Proposal[];
  onApplied: (applied: Proposal[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [appliedCount, setAppliedCount] = useState<number | null>(null);

  function run(request: string) {
    setText(request);
    const result = propose(request);
    setProposals(result);
    setChecked(new Set(result.map((p) => p.id)));
    setAppliedCount(null);
  }

  function apply() {
    if (!proposals) return;
    const chosen = proposals.filter((p) => checked.has(p.id));
    chosen.forEach((p) => p.apply());
    setAppliedCount(chosen.length);
    setProposals(null);
    onApplied(chosen);
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full items-center gap-2 rounded-lyra-sm border border-lyra-border-active bg-lyra-bg-active-subtle px-3 text-left text-[13px] font-medium text-lyra-fg-active-strong transition-colors hover:bg-lyra-bg-active-moderate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
      >
        <AiIcon className="h-4 w-4" />
        Ask AI to configure this profile
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lyra-sm border border-lyra-border-active bg-lyra-bg-active-subtle p-3">
      <div className="flex items-center gap-2">
        <AiIcon className="h-4 w-4" />
        <span className="flex-1 text-[13px] font-semibold text-lyra-fg-default">Ask AI</span>
        <button
          type="button"
          aria-label="Close Ask AI"
          onClick={() => {
            setOpen(false);
            setProposals(null);
          }}
          className="flex h-6 w-6 items-center justify-center rounded-lyra-xs text-lyra-fg-secondary hover:bg-lyra-state-hover"
        >
          <X className="h-3.5 w-3.5" strokeWidth={2} />
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) run(text);
        }}
        className="flex flex-col gap-2"
      >
        <textarea
          id="ai-assist-request"
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='e.g. "Hide WEM and Report Issue, turn off typing indicators"'
          aria-label="Describe what to change"
          className="w-full resize-none rounded-lyra-sm border border-lyra-border-default bg-lyra-bg-control px-2.5 py-2 text-[13px] leading-5 text-lyra-fg-default placeholder:text-lyra-fg-disabled focus:border-lyra-border-active focus:outline-none"
        />
        <Button type="submit" size="sm" className="self-end gap-1.5" disabled={!text.trim()}>
          <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          Suggest changes
        </Button>
      </form>

      {!proposals && appliedCount === null && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] text-lyra-fg-secondary">Try:</span>
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => run(ex)}
              className="rounded-lyra-sm px-1.5 py-1 text-left text-[12px] text-lyra-fg-action hover:bg-lyra-state-hover"
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {proposals && proposals.length === 0 && (
        <p className="text-[12px] text-lyra-fg-secondary">
          Nothing to change: no matching apps, tabs or settings, or they're already set that way.
        </p>
      )}

      {proposals && proposals.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-lyra-border-subtle pt-2">
          <span className="text-[12px] font-medium text-lyra-fg-default">
            {proposals.length} proposed {proposals.length === 1 ? "change" : "changes"}
          </span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {proposals.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-start gap-2 text-[12px] leading-4 text-lyra-fg-default">
                  <input
                    type="checkbox"
                    checked={checked.has(p.id)}
                    onChange={() =>
                      setChecked((prev) => {
                        const next = new Set(prev);
                        if (next.has(p.id)) next.delete(p.id);
                        else next.add(p.id);
                        return next;
                      })
                    }
                    className="mt-px accent-[var(--lyra-color-border-active)]"
                  />
                  {p.label}
                </label>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" onClick={() => setProposals(null)}>
              Discard
            </Button>
            <Button size="sm" onClick={apply} disabled={checked.size === 0}>
              Apply {checked.size}
            </Button>
          </div>
        </div>
      )}

      {appliedCount !== null && (
        <p className="text-[12px] text-lyra-fg-default">
          Applied {appliedCount} {appliedCount === 1 ? "change" : "changes"}. Review them in the tree; nothing is
          saved until you click Save.
        </p>
      )}
    </div>
  );
}
