import * as React from "react";
import { useState, useRef, useEffect } from "react";
import { ArrowDown, ArrowUp, Box, CheckCircle2, ChevronRight, EyeOff, GripVertical, MinusCircle, Pin, Sparkles, Trash2, X } from "lucide-react";
import {
  cn,
  AdminShell,
  Button,
  Input,
  TabList,
  Tab,
  TabPanel,
  Switch,
  Select,
  Checkbox,
  SearchInput,
  ContentArea,
  AiIcon,
  Chip,
  Tooltip,
  type SelectOption,
  type TreeMenuItem,
} from "../lyra-ui/src";
import { ToggleChip, ToggleChipGroup, type ToggleChipOption } from "./toggle-chip";
import {
  LoginVoicePreferencesTab,
  AVNotificationsTab,
  DisplayKeyboardTab,
  ReleaseTag,
  TabHiddenContext,
} from "./settings-page-tile";
import { AppShellHeader } from "./app-header";
import { SettingsTree, AiAssistPanel, type TreeGroup, type TreeNode, type Proposal } from "./settings-tree";
import {
  AiGuidedSetup,
  DraftNodeNote,
  draftMark,
  pendingCount,
  changeCount,
  useDraftOps,
  type DraftItem,
  type SetupPhase,
  type SetupTarget,
} from "./ai-guided-setup";

/* ── Sample data — matches the "Create Desktop Profile" Figma frame,
 * reconciled against the real production page at
 * na1.nice-incontact.com/apps/#/desktop-profiles/profiles/create for the
 * "product demo reference" build (see `DesktopProfilesDemo`): the
 * Conversations app toggle, the Skills Directory App option and singular
 * "Standard Address Book" label, and the "Defined by agent" default
 * screen size were all added to match what that page actually ships. ── */

/* Keys for the 3 rows flagged in the "agent-drafted profile" preview —
 * see `aiDraftPreview` in `CreateDesktopProfilePage`. Exported so a
 * caller (e.g. `ReviewQueuePage`, via `DesktopProfilesDemo`) can deep-link
 * straight to one of these flagged rows via `initialFocusItem`. */
export type ReviewItemKey = "queue-counter" | "outbound-calling" | "directory-app";

const NAV_ITEMS: TreeMenuItem[] = [
  { icon: <Box className="h-4 w-4" strokeWidth={1.5} />, label: "Desktop Profiles", active: true },
  { icon: <Box className="h-4 w-4" strokeWidth={1.5} />, label: "Configurations" },
  { icon: <Box className="h-4 w-4" strokeWidth={1.5} />, label: "ACS Onboarding" },
];

const AGENT_VERSION_OPTIONS: SelectOption[] = [
  { value: "current", label: "Current" },
  { value: "previous", label: "Previous" },
];

const SCREEN_SIZE_OPTIONS: SelectOption[] = [
  { value: "defined-by-agent", label: "Defined by agent" },
  { value: "full-screen", label: "Full Screen" },
  { value: "windowed", label: "Windowed" },
];

/* AW-64046 — Digital Channels: control whether agents can preview Digital
 * Contacts from the Interactions tab of Search, and whether they can send
 * messages on ones they don't own. Three levels per the capability's
 * high-level overview (no partial/indeterminate state — always exactly one
 * of these). */
const DIGITAL_CONTACT_PREVIEW_OPTIONS: SelectOption[] = [
  { value: "enabled-with-send", label: "Enabled with Send" },
  { value: "enabled-without-send", label: "Enabled without Send" },
  { value: "disabled", label: "Disabled" },
];

const DIRECTORY_APP_OPTIONS: ToggleChipOption[] = [
  { value: "search", label: "Search" },
  { value: "all", label: "All" },
  { value: "favorites", label: "Favorites" },
  { value: "agents", label: "Agents" },
  { value: "skills", label: "Skills" },
  { value: "teams", label: "Teams" },
  { value: "standard-address-book", label: "Standard Address Book" },
];

const UNAVAILABLE_STATUS_OPTIONS: ToggleChipOption[] = [
  { value: "code", label: "Unavailable Code" },
  { value: "timer", label: "Timer" },
];

const OUTBOUND_CALLING_OPTIONS: ToggleChipOption[] = [
  { value: "ad-hoc", label: "Ad Hoc" },
  { value: "redial", label: "Redial" },
  { value: "agent", label: "Agent" },
  { value: "address-book", label: "Address Book" },
  { value: "skill", label: "Skill" },
  { value: "elevation", label: "Elevation" },
  { value: "save-and-redial", label: "Save & Redial" },
  { value: "transfer", label: "Transfer" },
];

/* ── Assigned Teams — sample directory of real-looking teams (names
 * mirror the actual production "Add Team" picker), plus one standing in
 * for the new-hire cohort this whole demo is about. Assignment only
 * becomes possible once a profile exists (mode === "edit"), matching the
 * real app: the Create page has no Assigned Teams tab at all. ── */
interface TeamRow {
  id: string;
  name: string;
  assignedUsers: number;
  status: "active" | "inactive";
}

export const AVAILABLE_TEAMS: TeamRow[] = [
  { id: "auto-attendant", name: "Auto Attendant", assignedUsers: 0, status: "active" },
  { id: "cxone-agent-team", name: "CXone Agent Team", assignedUsers: 13, status: "active" },
  { id: "default-team", name: "DefaultTeam", assignedUsers: 85, status: "active" },
  { id: "others-team", name: "Others Team", assignedUsers: 1, status: "active" },
  { id: "sfa-team", name: "SFA Team", assignedUsers: 8, status: "active" },
  { id: "test-cxa-team", name: "Test CXA team", assignedUsers: 0, status: "active" },
  { id: "ppe-agent-team", name: "PPE - Agent", assignedUsers: 5, status: "active" },
  { id: "new-hire-training-team", name: "New Hire Training Team", assignedUsers: 12, status: "active" },
];

/* ── Page chrome ──
 * Outer shell (AppShellHeader) migrated from the `lyra-ux-templates-main`
 * reference app — see app-header.tsx for the source pattern. The left
 * icon rail (AppShellSidebar / app-sidebar.tsx) from that same template
 * was tried here too but removed — it's not relevant for this build,
 * since AdminShell's own inner tree already covers navigation for this
 * app. In a real consuming app this header chrome is supplied once and
 * shared across every page. */

/* ── A section header bar ("Apps" / "Additional Settings") ── */
function SectionHeader({ children }: { children: React.ReactNode }) {
  return (
    <div className="lyra-label rounded-t-lyra-sm border border-b-0 border-lyra-border-subtle bg-lyra-bg-surface-container-subtle px-4 py-2 text-lyra-fg-secondary">
      {children}
    </div>
  );
}

/*
 * A label + trailing-control row inside a section. Shared by both the
 * "Apps" switches and the "Additional Settings" fields so every row's
 * control (switch, select, chip group) starts in the exact same column —
 * the label cell is a fixed width and the control cell always begins
 * right after it, regardless of section.
 *
 * `reviewBadge` and `highlighted` are optional, used only by the
 * "agent-drafted profile" preview (see `ReviewBadge` / `aiDraftPreview`
 * below) to flag the handful of rows an AI agent drafting this profile
 * couldn't confidently set alone. Forwards its ref so that preview can
 * scroll a flagged row into view from the summary banner's jump links.
 */
const SettingsFieldRow = React.forwardRef<
  HTMLDivElement,
  {
    label: string;
    children: React.ReactNode;
    align?: "center" | "start";
    reviewBadge?: React.ReactNode;
    highlighted?: boolean;
  }
>(({ label, children, align = "center", reviewBadge, highlighted }, ref) => {
  return (
    <div
      ref={ref}
      data-setting={label}
      className={cn(
        "flex gap-6 border-t border-lyra-border-subtle px-4 py-3 first:border-t-0",
        align === "center" ? "items-center" : "items-start",
        highlighted && "bg-lyra-bg-active-subtle ring-1 ring-inset ring-lyra-border-active"
      )}
    >
      <span className="flex w-[220px] flex-shrink-0 items-center gap-2 text-[14px] font-bold leading-5 text-lyra-fg-default">
        {label}
        {reviewBadge}
      </span>
      <div className="flex flex-1 items-center">{children}</div>
    </div>
  );
});
SettingsFieldRow.displayName = "SettingsFieldRow";

/* AW-61857, rev. 2 — Dave's call: scale the first pass back. The Apps
 * rows above go back to plain toggle rows (no grip, no arrows, no
 * header caption) — reordering doesn't live there anymore. Instead one
 * collapsed-by-default accordion row, "Navigation Ordering", sits at
 * the bottom of the Apps list: its title and the "Agent Editable" chip
 * are always visible; expanding it reveals Left Navigation Order and
 * App Space Order as two independent small lists, each still
 * drag-or-arrow reorderable — the same interaction as before, just
 * relocated and, at 12px/11px, considerably more compact. Only one
 * "Agent Editable" chip governs both lists together (Dave's sketch
 * shows one chip, not two). `page-order-editor.tsx` remains untouched
 * and unused, same as the first pass. */

interface OrderListItem {
  key: string;
  label: string;
}

/** Left Nav has no existing data model anywhere in this prototype (App
 * Space already had `APPS`) — the real 12-item list and order from
 * Dave's reference screenshot of the actual rail, 8 shown above the
 * "More" cutoff (Desk through Custom Workspace) and 4 below it
 * (Reporting, Settings, WEM, Help). */
const LEFT_NAV_ITEMS: OrderListItem[] = [
  { key: "nav-desk", label: "Desk" },
  { key: "nav-contact-history", label: "Contact History" },
  { key: "nav-search", label: "Search" },
  { key: "nav-queue", label: "Queue" },
  { key: "nav-directory", label: "Directory" },
  { key: "nav-schedule", label: "Schedule" },
  { key: "nav-launch", label: "Launch" },
  { key: "nav-custom-workspace", label: "Custom Workspace" },
  { key: "nav-reporting", label: "Reporting" },
  { key: "nav-settings", label: "Settings" },
  { key: "nav-wem", label: "WEM" },
  { key: "nav-internal-chat", label: "Internal Chat" },
  { key: "nav-help", label: "Help" },
];

/** App Space Order's content, per Dave's call to match both lists —
 * same labels and order as `LEFT_NAV_ITEMS`, no longer sourced from the
 * real `APPS` toggle list above. Its own key prefix ("appspace-" vs.
 * "nav-") keeps the two lists' items distinct, so dragging a row in one
 * list never collides with a same-named row in the other (matters for
 * `orderDrag`'s shared `key` and each list's React keys). */
const APP_SPACE_ITEMS: OrderListItem[] = LEFT_NAV_ITEMS.map((item) => ({
  key: item.key.replace("nav-", "appspace-"),
  label: item.label,
}));

/** Several of the 12 nav/app-space items are really just the
 * corresponding row in the Apps section above wearing a different
 * label prefix — e.g. "nav-schedule" is the "schedule" app. Maps an
 * item's key suffix (after stripping its "nav-"/"appspace-" prefix) to
 * the `apps` toggle key that gates it. Desk, Directory, Settings and
 * Help have no such row — they're core navigation, not app toggles —
 * so they're simply absent here and always shown. */
const ORDER_ITEM_APP_KEY: Record<string, string> = {
  "contact-history": "contact-history",
  search: "search",
  queue: "queue-counter",
  schedule: "schedule",
  launch: "launch",
  "custom-workspace": "custom-workspace",
  reporting: "reporting",
  wem: "wem",
  "internal-chat": "conversations",
};

/** True unless this item maps to an Apps-section toggle that's off —
 * an off app still appears in both order lists (see `MiniOrderList`
 * below), just pushed under everything that's on and shown disabled,
 * rather than removed outright. */
function isOrderItemAppOn(itemKey: string, apps: Record<string, boolean>): boolean {
  const suffix = itemKey.replace(/^nav-|^appspace-/, "");
  const appKey = ORDER_ITEM_APP_KEY[suffix];
  return appKey === undefined || apps[appKey] !== false;
}

/** How many items a rail/tab-strip can show before the rest fall into
 * its "···" overflow menu — used for both lists below. Matches
 * `RAIL_CAPACITY` in page-order-editor.tsx (kept as its own constant so
 * this section has no dependency on that now-unused file). */
const APP_RAIL_CAPACITY = 8;

/** Keyboard-reachable up/down reordering — visible at rest rather than
 * hidden behind hover, so it isn't mouse-only. */
function AppMoveButton({
  direction,
  disabled,
  onMove,
}: {
  direction: "up" | "down";
  disabled: boolean;
  onMove: () => void;
}) {
  const Icon = direction === "up" ? ArrowUp : ArrowDown;
  const label = direction === "up" ? "Move up" : "Move down";
  return (
    <Tooltip content={label} placement="top" asLabel disabled={disabled}>
      <button
        type="button"
        disabled={disabled}
        onClick={(e) => {
          e.stopPropagation();
          onMove();
        }}
        className={cn(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-lyra-xs border transition-colors",
          disabled
            ? "cursor-not-allowed border-transparent text-lyra-fg-disabled"
            : "border-lyra-border-subtle text-lyra-fg-secondary hover:bg-lyra-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
        )}
      >
        <Icon className="h-2.5 w-2.5" strokeWidth={1.5} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

/** AW-61857 (27.2) — pin an item for agents by default. Same 16px
 * footprint as the up/down arrows beside it, so rows don't grow. */
function PinButton({
  pinned,
  disabled,
  label,
  onToggle,
}: {
  pinned: boolean;
  disabled: boolean;
  label: string;
  onToggle: () => void;
}) {
  return (
    <Tooltip content={pinned ? "Unpin" : "Pin"} placement="top" asLabel disabled={disabled}>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={pinned}
        aria-label={pinned ? `Unpin ${label}` : `Pin ${label}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggle();
        }}
        className={cn(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-lyra-xs border transition-colors",
          disabled
            ? "cursor-not-allowed border-transparent text-lyra-fg-disabled"
            : pinned
              ? "border-lyra-border-active bg-lyra-bg-active-subtle text-lyra-fg-active-strong"
              : "border-lyra-border-subtle text-lyra-fg-secondary hover:bg-lyra-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
        )}
      >
        <Pin className="h-2.5 w-2.5" strokeWidth={2} fill={pinned ? "currentColor" : "none"} />
      </button>
    </Tooltip>
  );
}

/** One of the two independent lists inside the "Navigation" row's
 * always-open Menu Navigation section. `items` is the caller's fully
 * ordered list, on-items first — everything from index `onCount`
 * onward is an app that's off in the Apps section above: still shown,
 * so an admin always sees the full menu regardless of what's toggled,
 * but pushed below a divider and rendered disabled (no drag, no
 * up/down) since its position is decided by that toggle, not by hand. */
function MiniOrderList({
  items,
  onCount,
  draggingKey,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onMoveUp,
  onMoveDown,
  widthClassName,
  showOverflowLabel = true,
  pinnedKeys,
  onTogglePin,
}: {
  items: OrderListItem[];
  onCount: number;
  /** AW-61857 (27.2) — items an admin has pinned for agents by default. */
  pinnedKeys: Set<string>;
  onTogglePin: (key: string) => void;
  draggingKey: string | null;
  onDragStart: (key: string) => void;
  onDragEnter: (key: string) => void;
  onDragEnd: () => void;
  onMoveUp: (key: string) => void;
  onMoveDown: (key: string) => void;
  /** Fixed, content-sized width — intentionally NOT flex-1. Left Nav's
   * short labels and App Space's longer ones each get just the room
   * they need, sitting left-aligned side by side rather than both
   * stretching to split the row's full width evenly. */
  widthClassName: string;
  /** The shown/more cutoff divider always renders — this only toggles
   * its "More ellipsis" wording off (App Space Order, per Dave's call),
   * keeping the line itself as the shown/more boundary marker. The
   * off-items divider's "Off" wording always shows on both lists
   * regardless — unlike "More ellipsis" it isn't redundant to repeat,
   * since each list's off items can differ. */
  showOverflowLabel?: boolean;
}) {
  const hasOffItems = onCount < items.length;
  return (
    <div className={cn("flex-shrink-0 rounded-lyra-sm border border-lyra-border-subtle", widthClassName)}>
      <div className="flex flex-col">
        {items.map((item, index) => {
          const isOff = index >= onCount;
          return (
            <React.Fragment key={item.key}>
              {index === APP_RAIL_CAPACITY && index < onCount && (
                <div className="border-t border-lyra-border-subtle border-b border-b-lyra-border-strong px-3 py-1 text-[11px] italic leading-4 text-lyra-fg-disabled">
                  {showOverflowLabel && "More ellipsis"}
                </div>
              )}
              {index === onCount && onCount > 0 && hasOffItems && (
                <div className="border-t border-lyra-border-subtle px-3 py-1 text-[11px] italic leading-4 text-lyra-fg-disabled">
                  Off
                </div>
              )}
              <div
                draggable={!isOff}
                onDragStart={() => !isOff && onDragStart(item.key)}
                onDragEnter={() => !isOff && onDragEnter(item.key)}
                onDragEnd={onDragEnd}
                onDragOver={(e) => e.preventDefault()}
                className={cn(
                  "flex items-center gap-1.5 border-t border-lyra-border-subtle px-3 py-1.5 text-[12px] leading-4 first:border-t-0",
                  isOff
                    ? "bg-lyra-bg-surface-container-subtle text-lyra-fg-disabled"
                    : "text-lyra-fg-default",
                  draggingKey === item.key && "opacity-40"
                )}
              >
                <GripVertical
                  className={cn(
                    "h-3 w-3 shrink-0 text-lyra-fg-disabled",
                    isOff ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing"
                  )}
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{item.label}</span>
                <div className="flex items-center gap-0.5">
                  <PinButton
                    pinned={!isOff && pinnedKeys.has(item.key)}
                    disabled={isOff}
                    label={item.label}
                    onToggle={() => onTogglePin(item.key)}
                  />
                  <AppMoveButton
                    direction="up"
                    disabled={isOff || index === 0}
                    onMove={() => onMoveUp(item.key)}
                  />
                  <AppMoveButton
                    direction="down"
                    disabled={isOff || index === onCount - 1}
                    onMove={() => onMoveDown(item.key)}
                  />
                </div>
              </div>
            </React.Fragment>
          );
        })}
        {items.length === 0 && (
          <div className="px-3 py-2 text-[12px] text-lyra-fg-disabled">No apps in this profile yet.</div>
        )}
      </div>
    </div>
  );
}

/** Always-open row (no accordion): title, the shared "Agent Editable"
 * chip, and both lists all visible at once — no expand/collapse. Sole
 * occupant of its own "Navigation" section, so it carries no top
 * border of its own (the section wrapper already supplies one). */
function NavigationOrderingRow({
  agentEditable,
  onToggleAgentEditable,
  leftNavItems,
  leftNavOnCount,
  appSpaceItems,
  appSpaceOnCount,
  draggingKey,
  onDragStart,
  onDragEnd,
  onNavDragEnter,
  onAppSpaceDragEnter,
  onNavMoveUp,
  onNavMoveDown,
  onAppSpaceMoveUp,
  onAppSpaceMoveDown,
  pinnedNav,
  pinnedAppSpace,
  onToggleNavPin,
  onToggleAppSpacePin,
}: {
  agentEditable: boolean;
  onToggleAgentEditable: () => void;
  leftNavItems: OrderListItem[];
  /** How many of `leftNavItems`, counting from the front, are "on" —
   * everything from this index on is an off app, shown but disabled. */
  leftNavOnCount: number;
  appSpaceItems: OrderListItem[];
  appSpaceOnCount: number;
  draggingKey: string | null;
  onDragStart: (list: "nav" | "app", key: string) => void;
  onDragEnd: () => void;
  onNavDragEnter: (key: string) => void;
  onAppSpaceDragEnter: (key: string) => void;
  onNavMoveUp: (key: string) => void;
  onNavMoveDown: (key: string) => void;
  onAppSpaceMoveUp: (key: string) => void;
  onAppSpaceMoveDown: (key: string) => void;
  pinnedNav: Set<string>;
  pinnedAppSpace: Set<string>;
  onToggleNavPin: (key: string) => void;
  onToggleAppSpacePin: (key: string) => void;
}) {
  return (
    <div>
      <div className="flex items-center gap-6 px-4 py-3">
        {/* Always-visible labels for the two lists this row manages —
         * the affordance that there are two lists here, and that
         * they're each independently orderable, even before opening
         * this row. Fixed, content-sized widths (not flex-1) so the
         * columns sit left-aligned next to each other — Left
         * Navigation Order narrower, App Space Order wide enough for
         * its longer labels — instead of both stretching to split the
         * full row width. */}
        <div className="flex items-center gap-4">
          <span className="w-[188px] flex-shrink-0 truncate text-[13px] font-medium leading-5 text-lyra-fg-default">
            Left Menu Order
          </span>
          <span className="w-[210px] flex-shrink-0 truncate text-[13px] font-medium leading-5 text-lyra-fg-default">
            App Space Menu Order
          </span>
        </div>
        <ToggleChip label="Agent Editable" selected={agentEditable} onToggle={onToggleAgentEditable} />
        <span className="flex items-center gap-1.5 text-[12px] leading-4 text-lyra-fg-secondary">
          <Pin className="h-3 w-3" strokeWidth={2} fill="currentColor" aria-hidden="true" />
          Pinned for agents by default
          <ReleaseTag release="27.2" jira="AW-61857" />
        </span>
      </div>
      <div className="flex items-start gap-6 px-4 pb-4">
        <div className="flex gap-4">
          <MiniOrderList
            items={leftNavItems}
            onCount={leftNavOnCount}
            draggingKey={draggingKey}
            onDragStart={(key) => onDragStart("nav", key)}
            onDragEnter={onNavDragEnter}
            onDragEnd={onDragEnd}
            onMoveUp={onNavMoveUp}
            onMoveDown={onNavMoveDown}
            widthClassName="w-[188px]"
            pinnedKeys={pinnedNav}
            onTogglePin={onToggleNavPin}
          />
          <MiniOrderList
            items={appSpaceItems}
            onCount={appSpaceOnCount}
            draggingKey={draggingKey}
            onDragStart={(key) => onDragStart("app", key)}
            onDragEnter={onAppSpaceDragEnter}
            onDragEnd={onDragEnd}
            onMoveUp={onAppSpaceMoveUp}
            onMoveDown={onAppSpaceMoveDown}
            widthClassName="w-[210px]"
            showOverflowLabel={false}
            pinnedKeys={pinnedAppSpace}
            onTogglePin={onToggleAppSpacePin}
          />
        </div>
      </div>
    </div>
  );
}

/* ── Small "needs review" flag for a row an AI agent drafted but
 * couldn't confidently finish alone — see the `aiDraftPreview` toggle in
 * `CreateDesktopProfilePage` below. `title` carries the specific reason,
 * shown on hover, so the badge means something more than just "unsure." */
function ReviewBadge({ note }: { note: string }) {
  return (
    <span title={note}>
      <Chip
        color="orange"
        variant="subtle"
        className="px-1.5 py-0 text-[10px] font-semibold uppercase leading-4 tracking-wide"
      >
        Needs review
      </Chip>
    </span>
  );
}

/* ── Small Active/Inactive status cell, shared by the Assigned Teams
 * table here and by DesktopProfilesListPage — mirrors the real app's
 * green-check / gray-dash treatment. ── */
function StatusCell({ status }: { status: "active" | "inactive" }) {
  return status === "active" ? (
    <span className="inline-flex items-center gap-1.5 text-lyra-fg-default">
      <CheckCircle2 className="h-4 w-4 text-lyra-status-success-strong" strokeWidth={1.5} />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-lyra-fg-secondary">
      <MinusCircle className="h-4 w-4 text-lyra-fg-disabled" strokeWidth={1.5} />
      Inactive
    </span>
  );
}

/* ── "Add Team" modal — mirrors the real production picker: searchable
 * list of teams, multi-select via checkbox, Cancel/Confirm. The New Hire
 * Training Team row is highlighted since it's the one this demo's story
 * is about ("an admin has uploaded a group of new hires..."). ── */
function AddTeamModal({
  open,
  excludeIds,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  excludeIds: string[];
  onCancel: () => void;
  onConfirm: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setSearch("");
      setSelected([]);
    }
  }, [open]);

  if (!open) return null;

  const candidates = AVAILABLE_TEAMS.filter(
    (t) => !excludeIds.includes(t.id) && t.name.toLowerCase().includes(search.toLowerCase())
  );

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onCancel}
    >
      <div
        className="flex max-h-[80vh] w-[640px] flex-col rounded-lyra-lg border border-lyra-border-subtle bg-lyra-bg-surface-overlay shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-lyra-border-subtle px-5 py-4">
          <span className="text-[16px] font-bold leading-6 text-lyra-fg-default">Add Team</span>
          <button
            onClick={onCancel}
            aria-label="Close"
            className="flex h-6 w-6 items-center justify-center rounded-lyra-xs text-lyra-fg-secondary hover:text-lyra-fg-default"
          >
            <X className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
        <div className="flex items-center gap-3 border-b border-lyra-border-subtle px-5 py-3">
          <span className="lyra-body-sm text-lyra-fg-secondary">{candidates.length} Teams</span>
          <span className="lyra-body-sm text-lyra-fg-secondary">·</span>
          <span className="lyra-body-sm text-lyra-fg-secondary">{selected.length} Selected</span>
          <SearchInput
            aria-label="Search for Teams"
            placeholder="Search for Teams"
            value={search}
            onValueChange={setSearch}
            className="ml-auto w-[220px]"
          />
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="lyra-label flex gap-4 border-b border-lyra-border-subtle bg-lyra-bg-surface-container-subtle px-5 py-2 text-lyra-fg-secondary">
            <span className="w-5" />
            <span className="flex-1">Name</span>
            <span className="w-[120px]">Assigned Users</span>
          </div>
          {candidates.map((t) => {
            const isNewHireTeam = t.id === "new-hire-training-team";
            return (
              <label
                key={t.id}
                className={cn(
                  "flex cursor-pointer items-center gap-4 border-b border-lyra-border-subtle px-5 py-2.5 last:border-b-0 hover:bg-lyra-state-hover",
                  isNewHireTeam && "bg-lyra-bg-active-subtle"
                )}
              >
                <Checkbox checked={selected.includes(t.id)} onCheckedChange={() => toggle(t.id)} />
                <span className="flex flex-1 items-center gap-2 text-[14px] text-lyra-fg-default">
                  {t.name}
                  {isNewHireTeam && (
                    <Chip
                      color="orange"
                      variant="subtle"
                      className="px-1.5 py-0 text-[10px] font-semibold uppercase leading-4 tracking-wide"
                    >
                      Uploaded this week
                    </Chip>
                  )}
                </span>
                <span className="w-[120px] text-[14px] text-lyra-fg-default">{t.assignedUsers}</span>
              </label>
            );
          })}
          {candidates.length === 0 && (
            <div className="px-5 py-8 text-center text-[14px] text-lyra-fg-secondary">
              No teams match your search.
            </div>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-lyra-border-subtle px-5 py-4">
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button disabled={selected.length === 0} onClick={() => onConfirm(selected)}>
            Confirm
          </Button>
        </div>
      </div>
    </div>
  );
}

interface CreateDesktopProfilePageProps {
  /**
   * "create" (default) mirrors the real Create page: no Assigned Teams
   * tab yet (a profile can't have teams before it exists), and the page
   * actions are the AI-draft toggle + Cancel/Create. "edit" mirrors the
   * real Update page reached from the list: Assigned Teams becomes
   * available, and page actions are just Cancel/Save.
   */
  mode?: "create" | "edit";
  /** Assigned team ids to seed an "edit" instance with. */
  initialAssignedTeamIds?: string[];
  onCreate?: (profile: { name: string; description: string }) => void;
  onCancel?: () => void;
  onSave?: () => void;
  /** Fires whenever the assigned-teams set changes, so a parent list view can keep its "Assigned Teams" count in sync. */
  onTeamsChange?: (teamIds: string[]) => void;
  /** Overrides the left nav tree — lets a caller (e.g. `DesktopProfilesDemo`) inject shared, wired-up nav items instead of this file's static default. */
  navItems?: TreeMenuItem[];
  /** Which outer tab to land on — used to deep-link here (e.g. from the Review Queue) straight to a specific surface instead of always starting on Settings. */
  initialTab?: "settings" | "teams" | "settings-page";
  /** Which Agent Settings Page section to scroll to on mount, when `initialTab` is "settings-page" — every section is always on the page, so this scrolls rather than switches. */
  initialSettingsPageInnerTab?: "login-voice" | "av-notifications" | "display-keyboard" | "report-issue";
  /** Scrolls to and highlights one of the 3 AI-flagged rows on mount — the same jump the in-page review banner's chips perform, reachable from outside the page (e.g. the Review Queue). Only meaningful in "create" mode, where those rows exist. */
  initialFocusItem?: ReviewItemKey;
  /**
   * Shows the "Agent-drafted profile" banner (+ the 3 flagged-row
   * highlights) on mount. Only meaningful in "create" mode. This page no
   * longer decides that for itself — a fresh "New Desktop Profile" click
   * should land on a plain, empty form, not an AI overlay the admin never
   * asked for. The caller (`DesktopProfilesDemo`) passes `true` only for
   * the two entry points that are actually reviewing an AI draft: a
   * Review Queue item (which also sets `initialFocusItem`) or the AI
   * Assistant's "create a profile" action. Defaults to `false`.
   */
  showAiDraftPreview?: boolean;
  /** Opens the docked AI Assistant panel (owned by `DesktopProfilesDemo`, shared across every screen) — renders an "Ask AI" page action when provided. */
  onOpenAssistant?: () => void;
}

/* ── Settings tree catalogue (proto/settings-tree) ──
 * Every app an agent has, in production Agent Workspace's own order, read
 * from its Customize menu, with each app's real tabs as children. Apps
 * with a `toggleKey` can be switched off per profile (today's App
 * Visibility rows); the rest are always on. The idea: each app becomes
 * the home for its own settings, the way Settings (formerly the "Agent
 * Settings Page") already has per-tab, per-setting control. */
interface AgentTabDef {
  id: string;
  label: string;
}
interface AgentAppDef {
  id: string;
  label: string;
  /** Key into the page's `apps` state; absent = always on. */
  toggleKey?: string;
  group: "apps" | "appspace";
  tabs?: AgentTabDef[];
}

const AGENT_APPS: AgentAppDef[] = [
  { id: "desk", label: "Desk", group: "apps" },
  { id: "contact-history", label: "Contact History", toggleKey: "contact-history", group: "apps" },
  {
    id: "search",
    label: "Search",
    toggleKey: "search",
    group: "apps",
    tabs: [
      { id: "interactions", label: "Interactions" },
      { id: "messages", label: "Messages" },
      { id: "customers", label: "Customers" },
      { id: "threads", label: "Threads" },
    ],
  },
  { id: "queue", label: "Queue", toggleKey: "queue-counter", group: "apps" },
  {
    id: "directory",
    label: "Directory",
    group: "apps",
    tabs: [
      { id: "agents", label: "Agents" },
      { id: "skills", label: "Skills" },
      { id: "teams", label: "Teams" },
      { id: "standard-address-book", label: "Standard Address Book" },
    ],
  },
  { id: "schedule", label: "Schedule", toggleKey: "schedule", group: "apps", tabs: [{ id: "my-schedule", label: "My Schedule" }] },
  {
    id: "internal-chat",
    label: "Internal Chat",
    toggleKey: "conversations",
    group: "apps",
    tabs: [
      { id: "favorites", label: "Favorites" },
      { id: "recent-messages", label: "Recent Messages" },
      { id: "groups", label: "Groups" },
    ],
  },
  { id: "launch", label: "Launch", toggleKey: "launch", group: "apps" },
  {
    id: "wem",
    label: "WEM",
    toggleKey: "wem",
    group: "apps",
    tabs: [
      { id: "my-schedule", label: "My Schedule" },
      { id: "recent-interactions", label: "Recent Interactions" },
      { id: "schedule-requests", label: "Schedule Requests" },
      { id: "evaluations", label: "Evaluations" },
      { id: "shift-bidding", label: "Shift Bidding" },
      { id: "coaching-sessions", label: "Coaching Sessions" },
    ],
  },
  {
    id: "settings",
    label: "Settings",
    group: "apps",
    tabs: [
      { id: "login-voice", label: "Login & Voice Preferences" },
      { id: "av-notifications", label: "A/V Notifications" },
      { id: "display-keyboard", label: "Display & Keyboard" },
      { id: "information", label: "Information" },
      { id: "agent-skills", label: "Agent Skills" },
      { id: "report-issue", label: "Report Issue" },
    ],
  },
  { id: "custom-workspace", label: "Custom Workspace", toggleKey: "custom-workspace", group: "apps" },
  { id: "reporting", label: "Reporting", toggleKey: "reporting", group: "apps" },
  { id: "help", label: "Help", group: "apps" },
  { id: "customer-card", label: "Customer Card", group: "appspace" },
  { id: "multi-party", label: "Multi-party", group: "appspace" },
  { id: "agent-assist", label: "Agent Assist", group: "appspace" },
  { id: "copilot", label: "Copilot", group: "appspace" },
  { id: "quick-responses", label: "Quick Responses", group: "appspace" },
  { id: "screen-pop", label: "Screen Pop", group: "appspace" },
];

const DIGITAL_CHANNELS = [
  { id: "email", label: "Email" },
  { id: "webchat", label: "Webchat" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "sms", label: "SMS" },
];

/** Directory's areas map onto its existing filter chips, so the tree's
 * per-area visibility and the "Search Filters" chips are one setting. */
const DIRECTORY_TAB_CHIP: Record<string, string> = {
  agents: "agents",
  skills: "skills",
  teams: "teams",
  "standard-address-book": "standard-address-book",
};

/** The setting names inside each node — what tree search matches. Row
 * labels must match `data-setting` on the rendered row so a search hit
 * can scroll to and flash it. */
const NODE_SETTINGS: Record<string, string[]> = {
  "channel:voice": ["Outbound Calling", "Show Caller Phone Number"],
  "channel:digital": ["Agent-to-Patron Typing Indicators", "Unassign & Dismiss Assignments"],
  "channel:digital/email": ["Email Message Sort Order", "Send with Enter"],
  "channel:digital/webchat": ["Agent-to-Patron Typing Indicators", "Send with Enter"],
  "channel:digital/whatsapp": ["Agent-to-Patron Typing Indicators", "Send with Enter"],
  "channel:digital/sms": ["Agent-to-Patron Typing Indicators", "Send with Enter"],
  other: ["Agent Version", "Default Screen Size", "Closed Contact Confirmation", "Menu Navigation", "Left Menu Order", "App Space Menu Order"],
  "app:search/interactions": ["Digital Contact Preview"],
  "app:directory": ["Search Filters"],
  "app:directory/agents": ["Unavailable Status"],
  "app:directory/teams": ["Unavailable Status"],
  "app:screen-pop": ["Always Take Focus"],
  "app:settings/login-voice": [
    "Softphone Volume",
    "Auto Accept",
    "Ringtone",
    "Secondary Ringer Device",
    "Secondary Ringer Delay",
    "Microphone Noise Cancellation",
    "Speaker Noise Cancellation",
    "Jabra Call Control",
  ],
  "app:settings/av-notifications": ["New Voice Call", "New Agent Message", "New Digital Contact", "New Contact Reply", "End Chat or Call", "Tone"],
  "app:settings/display-keyboard": [
    "24 Hour Time",
    "Panel Open in Browser: General",
    "Panel Open in Browser: Page Action Only",
    "Email Message Sort Order",
    "Send with Enter",
  ],
};

const REVIEW_ITEM_NODE: Record<ReviewItemKey, string> = {
  "queue-counter": "app:queue",
  "outbound-calling": "channel:voice",
  "directory-app": "app:directory",
};

/** Title block at the top of every tree node's page: breadcrumb, title,
 * and on the right the node's own visibility control. */
const NodeHeader = React.forwardRef<
  HTMLDivElement,
  { crumb: string; title: string; titleTag?: React.ReactNode; right?: React.ReactNode; highlighted?: boolean; reviewBadge?: React.ReactNode }
>(({ crumb, title, titleTag, right, highlighted, reviewBadge }, ref) => (
  <div
    ref={ref}
    className={cn(
      "flex items-start justify-between gap-4 rounded-lyra-sm",
      highlighted && "bg-lyra-bg-active-subtle p-2 ring-1 ring-inset ring-lyra-border-active"
    )}
  >
    <div className="flex flex-col gap-0.5">
      <span className="text-[12px] leading-4 text-lyra-fg-secondary">{crumb}</span>
      <h2 className="m-0 flex items-center gap-2 text-[18px] font-semibold leading-6 text-lyra-fg-default">
        {title}
        {titleTag}
        {reviewBadge}
      </h2>
    </div>
    {right}
  </div>
));
NodeHeader.displayName = "NodeHeader";

function VisibilitySwitch({
  checked,
  onChange,
  onLabel,
  offLabel,
  ariaLabel,
  tag,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  onLabel: string;
  offLabel: string;
  ariaLabel: string;
  tag?: React.ReactNode;
}) {
  return (
    <label className="flex flex-shrink-0 items-center gap-2">
      <span className={cn("text-[12px] leading-4", checked ? "text-lyra-fg-secondary" : "font-medium text-lyra-fg-default")}>
        {checked ? onLabel : offLabel}
      </span>
      {tag}
      <Switch size="sm" checked={checked} onCheckedChange={onChange} aria-label={ariaLabel} />
    </label>
  );
}

function AlwaysOnPill() {
  return (
    <span className="flex-shrink-0 rounded-full border border-lyra-border-subtle px-2.5 py-0.5 text-[12px] leading-4 text-lyra-fg-secondary">
      Always on
    </span>
  );
}

function EmptySettings({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lyra-sm border border-dashed border-lyra-border-subtle px-4 py-6 text-center">
      <p className="lyra-body-sm mx-auto max-w-[460px] text-lyra-fg-secondary">{children}</p>
    </div>
  );
}

/** A list of child nodes (an app's tabs, or Digital Channels' channels)
 * shown on the parent's page: visibility switch per row, plus a link to
 * open the child. */
function ChildRows({
  title,
  rows,
}: {
  title: string;
  rows: { id: string; label: string; visible: boolean; onVisibleChange: (v: boolean) => void; onOpen: () => void; disabled?: boolean }[];
}) {
  return (
    <section>
      <SectionHeader>{title}</SectionHeader>
      <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-6 border-t border-lyra-border-subtle px-4 py-2.5 first:border-t-0">
            <button
              type="button"
              onClick={r.onOpen}
              className="flex w-[260px] flex-shrink-0 items-center gap-1 text-left text-[14px] font-bold leading-5 text-lyra-fg-default hover:text-lyra-fg-action"
            >
              {r.label}
              <ChevronRight className="h-3.5 w-3.5 text-lyra-fg-disabled" strokeWidth={2} aria-hidden="true" />
            </button>
            <div className={cn("flex flex-1 items-center", r.disabled && "opacity-50")}>
              <Switch
                size="sm"
                checked={r.visible}
                onCheckedChange={r.onVisibleChange}
                aria-label={`Show ${r.label} to agents`}
              />
              <span className="ml-2 text-[12px] text-lyra-fg-secondary">{r.visible ? "Visible" : "Hidden"}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** A setting that lives elsewhere but matters for this node — shown as a
 * link so there's one place it's actually set. */
function RelatedSettingRow({ label, where, onOpen }: { label: string; where: string; onOpen: () => void }) {
  return (
    <div data-setting={label} className="flex items-center gap-6 border-t border-lyra-border-subtle px-4 py-3 first:border-t-0">
      <span className="w-[220px] flex-shrink-0 text-[14px] font-bold leading-5 text-lyra-fg-default">{label}</span>
      <button type="button" onClick={onOpen} className="flex items-center gap-1 text-[13px] text-lyra-fg-action hover:underline">
        Set in {where}
        <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}

/** Says why a node's settings won't reach agents (app off, tab or
 * channel hidden) while keeping them editable underneath. */
function HiddenNote({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lyra-sm border border-lyra-border-subtle bg-lyra-bg-surface-container-subtle px-4 py-2.5 text-[12px] leading-4 text-lyra-fg-secondary">
      <EyeOff className="mt-px h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function CreateDesktopProfilePage({
  mode = "create",
  initialAssignedTeamIds = [],
  onCreate,
  onCancel,
  onSave,
  onTeamsChange,
  navItems = NAV_ITEMS,
  initialTab = "settings",
  initialSettingsPageInnerTab,
  initialFocusItem,
  showAiDraftPreview = false,
  onOpenAssistant,
}: CreateDesktopProfilePageProps) {
  /* The tree replaced General + Agent Settings Page, so "settings-page"
   * deep links now just select that app's node (see `selectedNode`). */
  const [tab, setTab] = useState<"settings" | "teams">(initialTab === "teams" ? "teams" : "settings");

  /* Defaults reflect this build's one demo scenario — an AI agent
   * drafting a profile for a newly-uploaded new-hire cohort (see
   * `DesktopProfilesDemo`) — rather than a blank form, since that's what
   * this page now exists to preview. */
  /* ── AI-guided setup (proto/ai-guided-setup) ──
   * New profiles open in AI setup; the header switch flips to the editor
   * (the tree) and back. Both edit the same state below; `draftItems`
   * records what AI changed and why. */
  const guidedCreate = mode === "create" && !showAiDraftPreview;
  const [setupMode, setSetupMode] = useState<"ai" | "editor">(guidedCreate ? "ai" : "editor");
  const [setupPhase, setSetupPhase] = useState<SetupPhase>("describe");
  const [draftItems, setDraftItems] = useState<DraftItem[] | null>(null);
  const [createNudge, setCreateNudge] = useState(0);

  const [profileName, setProfileName] = useState(guidedCreate ? "" : "New Employee Training");
  const [description, setDescription] = useState(guidedCreate ? "" :
    "Onboarding profile for the new-hire training cohort uploaded to Team Management this week."
  );

  const [apps, setApps] = useState<Record<string, boolean>>({
    search: true,
    "contact-history": true,
    "queue-counter": true,
    schedule: true,
    wem: false,
    launch: true,
    "custom-workspace": false,
    reporting: true,
    conversations: true,
  });

  const [agentVersion, setAgentVersion] = useState("current");
  const [screenSize, setScreenSize] = useState("defined-by-agent");
  const [directoryApp, setDirectoryApp] = useState<string[]>([
    "search",
    "favorites",
    "agents",
    "teams",
  ]);
  const [outboundCalling, setOutboundCalling] = useState<string[]>([
    "ad-hoc",
    "agent",
    "address-book",
    "skill",
  ]);
  const [closedContactConfirmation, setClosedContactConfirmation] = useState(true);
  const [showCallerPhoneNumber, setShowCallerPhoneNumber] = useState(true);
  const [unassignDismissAssignments, setUnassignDismissAssignments] = useState(true);
  const [digitalContactPreview, setDigitalContactPreview] = useState("enabled-with-send");

  /* ── Planned — 27.1 (design direction, not yet spec'd) ──
   * AW-61903, AW-61857, AW-60819 — all still status "New" with functional
   * requirements marked [TBD] in Jira. Defaults below reflect each
   * capability's stated "today's default behavior", not a finalized spec. */
  const [typingIndicators, setTypingIndicators] = useState(true);
  const [quickBarAgentCustomization, setQuickBarAgentCustomization] = useState(true);
  const [screenPopAlwaysStealFocus, setScreenPopAlwaysStealFocus] = useState(false);
  const [channels, setChannels] = useState<Record<string, boolean>>({ email: true, webchat: true, whatsapp: false, sms: true });
  /* AW-35954 (27.2), generalized: any app's tab, keyed "appId/tabId",
   * can be hidden from agents. Directory's areas are its existing filter
   * chips rather than separate state, so the two can't disagree. */
  const [tabVisible, setTabVisibleState] = useState<Record<string, boolean>>({});
  function isTabVisible(appId: string, tabId: string) {
    if (appId === "directory") return directoryApp.includes(DIRECTORY_TAB_CHIP[tabId]);
    return tabVisible[`${appId}/${tabId}`] ?? true;
  }
  function setTabVisibility(appId: string, tabId: string, v: boolean) {
    if (appId === "directory") {
      const chip = DIRECTORY_TAB_CHIP[tabId];
      setDirectoryApp((prev) => (v ? (prev.includes(chip) ? prev : [...prev, chip]) : prev.filter((c) => c !== chip)));
      return;
    }
    setTabVisibleState((prev) => ({ ...prev, [`${appId}/${tabId}`]: v }));
  }
  /* AW-67205 (27.2) — what the Directory app's Agents/Teams lists show
   * for an unavailable agent. Neither selected = generic "Unavailable".
   * The ticket hasn't settled one control vs. two; this shows two. */
  const [unavailableStatusDisplay, setUnavailableStatusDisplay] = useState<string[]>(["code", "timer"]);
  /* AW-61857 (27.2) — menu items pinned for agents by default. */
  const [pinnedNav, setPinnedNav] = useState<Set<string>>(() => new Set(["nav-desk", "nav-search"]));
  const [pinnedAppSpace, setPinnedAppSpace] = useState<Set<string>>(() => new Set(["appspace-desk"]));
  function togglePinned(setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  /* AW-61857, rev. 2 — order lives in its own "Navigation" section
   * (see `NavigationOrderingRow` above), not on the Apps rows
   * themselves. Left Nav and App Space
   * order independently; a single shared drag-state tags which list is
   * mid-drag, since only one list is ever being dragged at a time. */
  const [leftNavOrder, setLeftNavOrder] = useState<string[]>(() => LEFT_NAV_ITEMS.map((i) => i.key));
  const [appSpaceOrder, setAppSpaceOrder] = useState<string[]>(() => APP_SPACE_ITEMS.map((i) => i.key));
  const [orderDrag, setOrderDrag] = useState<{ list: "nav" | "app"; key: string } | null>(null);

  /* Move-up/down only ever fires from an "on" item's arrows — an off
   * item's arrows are disabled (see `MiniOrderList`) — so this swaps
   * with the nearest other ON item specifically, rather than the raw
   * adjacent array slot. Off items keep whatever raw position they're
   * already in either way, so an off item sitting between two on items
   * in storage never silently absorbs a move the admin can't see
   * happen (it's not rendered next to the item being moved). */
  function swapAdjacent(order: string[], key: string, direction: "up" | "down"): string[] {
    const onKeys = order.filter((k) => isOrderItemAppOn(k, apps));
    const onIdx = onKeys.indexOf(key);
    if (onIdx === -1) return order;
    const targetOnIdx = direction === "up" ? onIdx - 1 : onIdx + 1;
    if (targetOnIdx < 0 || targetOnIdx >= onKeys.length) return order;
    const targetKey = onKeys[targetOnIdx];
    const idx = order.indexOf(key);
    const targetIdx = order.indexOf(targetKey);
    const next = [...order];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    return next;
  }

  function reorderTo(order: string[], draggedKey: string, overKey: string): string[] {
    const next = order.filter((k) => k !== draggedKey);
    next.splice(next.indexOf(overKey), 0, draggedKey);
    return next;
  }

  function moveNavItem(key: string, direction: "up" | "down") {
    setLeftNavOrder((prev) => swapAdjacent(prev, key, direction));
  }
  function moveAppSpaceItem(key: string, direction: "up" | "down") {
    setAppSpaceOrder((prev) => swapAdjacent(prev, key, direction));
  }
  /* Reorders live as the dragged row passes over another one, rather
   * than waiting for a drop — one less event to wire up. */
  function dragNavOver(overKey: string) {
    if (orderDrag?.list !== "nav" || orderDrag.key === overKey) return;
    setLeftNavOrder((prev) => reorderTo(prev, orderDrag.key, overKey));
  }
  function dragAppSpaceOver(overKey: string) {
    if (orderDrag?.list !== "app" || orderDrag.key === overKey) return;
    setAppSpaceOrder((prev) => reorderTo(prev, orderDrag.key, overKey));
  }

  /* An app turned off in the Apps section above still shows in both
   * order lists — just pushed under everything that's on, past a
   * divider, and disabled (see `MiniOrderList`) — rather than removed
   * outright. `leftNavOrder`/`appSpaceOrder` themselves keep every
   * item's original stored position regardless of on/off (so
   * re-enabling an app restores it to wherever it was left rather than
   * appending to the end); this just reads them out on-items-first for
   * display. `onCount` tells `MiniOrderList` where that split falls. */
  function orderedForDisplay(order: string[], source: OrderListItem[]) {
    const items = order.map((key) => source.find((i) => i.key === key)!);
    const on = items.filter((item) => isOrderItemAppOn(item.key, apps));
    const off = items.filter((item) => !isOrderItemAppOn(item.key, apps));
    return { items: [...on, ...off], onCount: on.length };
  }
  const { items: leftNavItems, onCount: leftNavOnCount } = orderedForDisplay(leftNavOrder, LEFT_NAV_ITEMS);
  // Mirrors Left Menu Order's item set (see `APP_SPACE_ITEMS`), split by
  // the same Apps-section toggles.
  const { items: appSpaceItems, onCount: appSpaceOnCount } = orderedForDisplay(appSpaceOrder, APP_SPACE_ITEMS);

  /* ── "Agent-drafted profile" preview ──
   * A sketch of what this screen looks like when it's showing a profile an
   * AI agent (working from an uploaded new-hire roster elsewhere in the
   * app) actually drafted: most fields set with high confidence, a handful
   * flagged because they're real policy calls only a human admin should
   * make (does this training cohort get live Queue Counter access yet,
   * which Outbound Calling actions, how wide a Directory scope).
   *
   * Driven entirely by the `showAiDraftPreview` prop now, not a button on
   * this page — a fresh "New Desktop Profile" click should show a plain
   * empty form, since nothing has drafted anything yet. The banner only
   * has a reason to exist when the admin is actually reviewing something
   * the agent already produced, i.e. arrived here via a Review Queue item
   * or the AI Assistant's "create a profile" action — both set
   * `showAiDraftPreview`/`initialFocusItem` from outside (see
   * `DesktopProfilesDemo`). "edit" mode never shows it. */
  const aiDraftPreview = mode === "create" && showAiDraftPreview;
  const [pendingReviewJump, setPendingReviewJump] = useState<ReviewItemKey | null>(initialFocusItem ?? null);

  const queueCounterRowRef = useRef<HTMLDivElement>(null);
  const outboundCallingRowRef = useRef<HTMLDivElement>(null);
  const directoryAppRowRef = useRef<HTMLDivElement>(null);

  const reviewItemRefs: Record<ReviewItemKey, React.RefObject<HTMLDivElement | null>> = {
    "queue-counter": queueCounterRowRef,
    "outbound-calling": outboundCallingRowRef,
    "directory-app": directoryAppRowRef,
  };

  /* ── Tree selection ──
   * Every node's page stays mounted (just hidden), so settings inside
   * the Settings app's tabs keep their state as the admin moves around. */
  const [selectedNode, setSelectedNode] = useState<string>(() => {
    if (initialFocusItem) return REVIEW_ITEM_NODE[initialFocusItem];
    if (initialTab === "settings-page") return `app:settings/${initialSettingsPageInnerTab ?? "login-voice"}`;
    return "channel:voice";
  });
  const [highlightSetting, setHighlightSetting] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const nodePagesRef = useRef<HTMLDivElement>(null);

  function selectNode(id: string, setting?: string) {
    setSelectedNode(id);
    setTab("settings");
    setHighlightSetting(setting ?? null);
  }

  function jumpToReviewItem(key: ReviewItemKey) {
    setPendingReviewJump(key);
    selectNode(REVIEW_ITEM_NODE[key]);
  }

  useEffect(() => {
    if (!pendingReviewJump || tab !== "settings") return;
    reviewItemRefs[pendingReviewJump].current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setPendingReviewJump(null);
  }, [pendingReviewJump, tab, selectedNode]);

  // Opening a node starts at the top of its page — or, from a search hit,
  // scrolls to that setting and briefly flashes it.
  useEffect(() => {
    if (pendingReviewJump) return;
    if (!highlightSetting) {
      scrollRef.current?.scrollTo({ top: 0 });
      return;
    }
    const page = nodePagesRef.current?.querySelector(`[data-node="${selectedNode}"]`);
    const row = page?.querySelector<HTMLElement>(`[data-setting="${CSS.escape(highlightSetting)}"]`);
    if (!row) return;
    const flash = ["ring-2", "ring-inset", "ring-lyra-border-active", "bg-lyra-bg-active-subtle"];
    row.scrollIntoView({ behavior: "smooth", block: "center" });
    row.classList.add(...flash);
    const t = setTimeout(() => row.classList.remove(...flash), 2200);
    return () => {
      clearTimeout(t);
      row.classList.remove(...flash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNode, highlightSetting]);

  /* ── Tree ── */
  const appOff = (app: AgentAppDef) => (app.toggleKey ? !apps[app.toggleKey] : false);
  const appNode = (app: AgentAppDef): TreeNode => ({
    id: `app:${app.id}`,
    label: app.label,
    off: appOff(app),
    meta: app.toggleKey ? undefined : "Always on",
    settings: NODE_SETTINGS[`app:${app.id}`],
    children: app.tabs?.map((t) => ({
      id: `app:${app.id}/${t.id}`,
      label: t.label,
      off: appOff(app) || !isTabVisible(app.id, t.id),
      settings: NODE_SETTINGS[`app:${app.id}/${t.id}`],
    })),
  });
  const treeGroups: TreeGroup[] = [
    {
      label: "Channels",
      nodes: [
        { id: "channel:voice", label: "Voice Calls", settings: NODE_SETTINGS["channel:voice"] },
        {
          id: "channel:digital",
          label: "Digital Channels",
          settings: NODE_SETTINGS["channel:digital"],
          children: DIGITAL_CHANNELS.map((c) => ({
            id: `channel:digital/${c.id}`,
            label: c.label,
            off: !channels[c.id],
            settings: NODE_SETTINGS[`channel:digital/${c.id}`],
          })),
        },
      ],
    },
    { label: "Apps", nodes: AGENT_APPS.filter((a) => a.group === "apps").map(appNode) },
    { label: "App Space", nodes: AGENT_APPS.filter((a) => a.group === "appspace").map(appNode) },
    { label: "", nodes: [{ id: "other", label: "Other", settings: NODE_SETTINGS.other }] },
  ];

  /* ── AI assist (scripted for the POC) ──
   * Reads the request clause by clause ("hide X, turn off Y and Z"),
   * matches app, tab, channel and setting names, and proposes only the
   * changes that would actually change something. Nothing is applied
   * until the admin approves the list. */
  const DEFAULT_OUTBOUND = ["ad-hoc", "agent", "address-book", "skill"];
  interface AiTarget {
    terms: string[];
    label: string;
    kind: "tab" | "toggle";
    nodeId: string;
    get: () => boolean;
    set: (v: boolean) => void;
  }
  function aiTargets(): AiTarget[] {
    const t: AiTarget[] = [];
    for (const app of AGENT_APPS) {
      if (app.toggleKey) {
        const key = app.toggleKey;
        t.push({
          terms: [app.label.toLowerCase(), ...(app.id === "queue" ? ["queue counter"] : [])],
          label: `${app.label} app`,
          kind: "toggle",
          nodeId: `app:${app.id}`,
          get: () => apps[key],
          set: (v) => setApps((prev) => ({ ...prev, [key]: v })),
        });
      }
      for (const tab of app.tabs ?? []) {
        const extra =
          tab.id === "login-voice"
            ? ["login and voice", "voice preferences", "voice tabs", "voice tab"]
            : tab.id === "report-issue"
              ? ["report an issue"]
              : [];
        t.push({
          terms: [tab.label.toLowerCase(), ...extra],
          label: `${tab.label} tab (${app.label})`,
          kind: "tab",
          nodeId: `app:${app.id}/${tab.id}`,
          get: () => isTabVisible(app.id, tab.id),
          set: (v) => setTabVisibility(app.id, tab.id, v),
        });
      }
    }
    for (const c of DIGITAL_CHANNELS) {
      t.push({
        terms: [c.label.toLowerCase(), ...(c.id === "webchat" ? ["web chat"] : c.id === "sms" ? ["text messag"] : [])],
        label: `${c.label} channel`,
        kind: "toggle",
        nodeId: `channel:digital/${c.id}`,
        get: () => channels[c.id],
        set: (v) => setChannels((prev) => ({ ...prev, [c.id]: v })),
      });
    }
    t.push({ terms: ["typing indicator"], label: "Agent-to-Patron Typing Indicators", kind: "toggle", nodeId: "channel:digital", get: () => typingIndicators, set: setTypingIndicators });
    t.push({ terms: ["take focus", "screen pop"], label: "Screen Pop: Always Take Focus", kind: "toggle", nodeId: "app:screen-pop", get: () => screenPopAlwaysStealFocus, set: setScreenPopAlwaysStealFocus });
    t.push({ terms: ["closed contact"], label: "Closed Contact Confirmation", kind: "toggle", nodeId: "other", get: () => closedContactConfirmation, set: setClosedContactConfirmation });
    t.push({ terms: ["caller phone", "caller number"], label: "Show Caller Phone Number", kind: "toggle", nodeId: "channel:voice", get: () => showCallerPhoneNumber, set: setShowCallerPhoneNumber });
    t.push({ terms: ["unassign"], label: "Unassign & Dismiss Assignments", kind: "toggle", nodeId: "channel:digital", get: () => unassignDismissAssignments, set: setUnassignDismissAssignments });
    t.push({
      terms: ["outbound"],
      label: "Outbound Calling (all call types)",
      kind: "toggle",
      nodeId: "channel:voice",
      get: () => outboundCalling.length > 0,
      set: (v) => setOutboundCalling(v ? DEFAULT_OUTBOUND : []),
    });
    return t;
  }

  function wantedChanges(text: string): [AiTarget, boolean][] {
    const targets = aiTargets();
    const byLabel = (label: string) => targets.find((x) => x.label === label);
    const wanted = new Map<AiTarget, boolean>();
    const lower = text.toLowerCase();

    if (/new[\s-]?hire/.test(lower)) {
      [["WEM app", false], ["Reporting app", false], ["Report Issue tab (Settings)", false], ["Information tab (Settings)", false]].forEach(
        ([label, v]) => {
          const tgt = byLabel(label as string);
          if (tgt) wanted.set(tgt, v as boolean);
        }
      );
    }

    const pairs = targets
      .flatMap((tgt) => tgt.terms.map((term) => ({ tgt, term })))
      .sort((x, y) => y.term.length - x.term.length);
    let verb: boolean | null = null;
    for (const raw of lower.split(/,|;|\band\b|\.\s/)) {
      let clause = ` ${raw} `;
      if (/\b(hide|turn off|switch off|disable|remove|block|without|no)\b/.test(clause)) verb = false;
      else if (/\b(show|turn on|switch on|enable|allow|give|unhide|add)\b/.test(clause)) verb = true;
      for (const { tgt, term } of pairs) {
        const i = clause.indexOf(term);
        if (i < 0) continue;
        wanted.set(tgt, verb ?? false);
        clause = clause.slice(0, i) + " ".repeat(term.length) + clause.slice(i + term.length);
      }
    }

    return [...wanted.entries()].filter(([tgt, v]) => tgt.get() !== v);
  }

  function proposeChanges(text: string): Proposal[] {
    return wantedChanges(text).map(([tgt, v], i) => ({
        id: `${i}-${tgt.label}`,
        label: `${tgt.kind === "tab" ? (v ? "Show" : "Hide") : v ? "Turn on" : "Turn off"} ${tgt.label}`,
        nodeId: tgt.nodeId,
        apply: () => tgt.set(v),
      }));
  }

  /* ── AI-guided setup wiring ── */
  const setupTargets: SetupTarget[] = aiTargets().map((t) => ({
    label: t.label,
    nodeId: t.nodeId,
    kind: t.kind,
    value: t.get(),
    set: t.set,
  }));
  const draftOps = useDraftOps(draftItems, setDraftItems, setupTargets);
  const draftPending = draftItems ? pendingCount(draftItems) : 0;
  const draftChanges = draftItems ? changeCount(draftItems) : 0;
  const markTree = (nodes: TreeNode[]): TreeNode[] =>
    nodes.map((n) => ({ ...n, ai: draftMark(draftItems, n.id), children: n.children && markTree(n.children) }));
  const markedTreeGroups = treeGroups.map((g) => ({ ...g, nodes: markTree(g.nodes) }));

  function openEditor(nodeId?: string) {
    if (nodeId) selectNode(nodeId);
    setSetupMode("editor");
  }
  function backToReview() {
    setSetupPhase("review");
    setSetupMode("ai");
  }
  function handleCreate() {
    if (draftPending > 0) {
      backToReview();
      setCreateNudge((n) => n + 1);
      return;
    }
    onCreate?.({ name: profileName, description });
  }

  /* ── One page per tree node ── */
  const reviewBadgeFor = (note: string) => (aiDraftPreview ? <ReviewBadge note={note} /> : undefined);
  const nodePages: [string, React.ReactNode][] = [];

  nodePages.push([
    "channel:voice",
    <>
      <NodeHeader crumb="Channels" title="Voice Calls" />
      <section>
        <SectionHeader>Voice settings</SectionHeader>
        <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
          <SettingsFieldRow
            label="Outbound Calling"
            align="start"
            ref={aiDraftPreview ? outboundCallingRowRef : undefined}
            highlighted={aiDraftPreview}
            reviewBadge={reviewBadgeFor("Trainees may not be ready for Transfer or Elevation yet — confirm which outbound actions this cohort should have.")}
          >
            <ToggleChipGroup options={OUTBOUND_CALLING_OPTIONS} values={outboundCalling} onValuesChange={setOutboundCalling} />
          </SettingsFieldRow>
          <SettingsFieldRow label="Show Caller Phone Number">
            <Switch size="sm" checked={showCallerPhoneNumber} onCheckedChange={setShowCallerPhoneNumber} aria-label="Show Caller Phone Number" />
          </SettingsFieldRow>
        </div>
      </section>
    </>,
  ]);

  nodePages.push([
    "channel:digital",
    <>
      <NodeHeader crumb="Channels" title="Digital Channels" />
      <section>
        <SectionHeader>Digital settings</SectionHeader>
        <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
          <SettingsFieldRow label="Agent-to-Patron Typing Indicators" reviewBadge={<ReleaseTag release="27.2" jira="AW-61903" />}>
            <Switch size="sm" checked={typingIndicators} onCheckedChange={setTypingIndicators} aria-label="Agent-to-Patron Typing Indicators" />
          </SettingsFieldRow>
          <SettingsFieldRow label="Unassign & Dismiss Assignments">
            <Switch size="sm" checked={unassignDismissAssignments} onCheckedChange={setUnassignDismissAssignments} aria-label="Unassign & Dismiss Assignments" />
          </SettingsFieldRow>
        </div>
      </section>
      <ChildRows
        title="Channels"
        rows={DIGITAL_CHANNELS.map((c) => ({
          id: c.id,
          label: c.label,
          visible: channels[c.id],
          onVisibleChange: (v: boolean) => setChannels((prev) => ({ ...prev, [c.id]: v })),
          onOpen: () => selectNode(`channel:digital/${c.id}`),
        }))}
      />
    </>,
  ]);

  for (const c of DIGITAL_CHANNELS) {
    const on = channels[c.id];
    nodePages.push([
      `channel:digital/${c.id}`,
      <>
        <NodeHeader
          crumb="Channels › Digital Channels"
          title={c.label}
          right={
            <VisibilitySwitch
              checked={on}
              onChange={(v) => setChannels((prev) => ({ ...prev, [c.id]: v }))}
              onLabel="Channel available to agents"
              offLabel="Channel off for agents"
              ariaLabel={`Make ${c.label} available to agents`}
            />
          }
        />
        {!on && <HiddenNote>Agents in this profile won't handle {c.label} contacts. The related settings below still apply to the other channels.</HiddenNote>}
        <section>
          <SectionHeader>Related settings</SectionHeader>
          <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
            {c.id === "email" ? (
              <RelatedSettingRow
                label="Email Message Sort Order"
                where="Settings › Display & Keyboard"
                onOpen={() => selectNode("app:settings/display-keyboard", "Email Message Sort Order")}
              />
            ) : (
              <RelatedSettingRow
                label="Agent-to-Patron Typing Indicators"
                where="Digital Channels"
                onOpen={() => selectNode("channel:digital", "Agent-to-Patron Typing Indicators")}
              />
            )}
            <RelatedSettingRow
              label="Send with Enter"
              where="Settings › Display & Keyboard"
              onOpen={() => selectNode("app:settings/display-keyboard", "Send with Enter")}
            />
          </div>
        </section>
      </>,
    ]);
  }

  nodePages.push([
    "other",
    <>
      <NodeHeader crumb="Not tied to one channel or app" title="Other" />
      <section>
        <SectionHeader>Workspace</SectionHeader>
        <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
          <SettingsFieldRow label="Agent Version">
            <Select options={AGENT_VERSION_OPTIONS} value={agentVersion} onValueChange={setAgentVersion} className="w-[220px]" />
          </SettingsFieldRow>
          <SettingsFieldRow label="Default Screen Size">
            <Select options={SCREEN_SIZE_OPTIONS} value={screenSize} onValueChange={setScreenSize} className="w-[220px]" />
          </SettingsFieldRow>
          <SettingsFieldRow label="Closed Contact Confirmation">
            <Switch size="sm" checked={closedContactConfirmation} onCheckedChange={setClosedContactConfirmation} aria-label="Closed Contact Confirmation" />
          </SettingsFieldRow>
        </div>
      </section>
      <section data-setting="Menu Navigation">
        <SectionHeader>Menu Navigation</SectionHeader>
        <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
          <NavigationOrderingRow
            agentEditable={quickBarAgentCustomization}
            onToggleAgentEditable={() => setQuickBarAgentCustomization((v) => !v)}
            leftNavItems={leftNavItems}
            leftNavOnCount={leftNavOnCount}
            appSpaceItems={appSpaceItems}
            appSpaceOnCount={appSpaceOnCount}
            draggingKey={orderDrag?.key ?? null}
            onDragStart={(list, key) => setOrderDrag({ list, key })}
            onDragEnd={() => setOrderDrag(null)}
            onNavDragEnter={dragNavOver}
            onAppSpaceDragEnter={dragAppSpaceOver}
            onNavMoveUp={(key) => moveNavItem(key, "up")}
            onNavMoveDown={(key) => moveNavItem(key, "down")}
            onAppSpaceMoveUp={(key) => moveAppSpaceItem(key, "up")}
            onAppSpaceMoveDown={(key) => moveAppSpaceItem(key, "down")}
            pinnedNav={pinnedNav}
            pinnedAppSpace={pinnedAppSpace}
            onToggleNavPin={(key) => togglePinned(setPinnedNav, key)}
            onToggleAppSpacePin={(key) => togglePinned(setPinnedAppSpace, key)}
          />
        </div>
      </section>
    </>,
  ]);

  for (const app of AGENT_APPS) {
    const off = appOff(app);
    const groupLabel = app.group === "apps" ? "Apps" : "App Space";
    const isQueueReview = aiDraftPreview && app.id === "queue";
    const appSettings =
      app.id === "directory" ? (
        <section>
          <SectionHeader>Directory settings</SectionHeader>
          <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
            <SettingsFieldRow
              label="Search Filters"
              align="start"
              ref={aiDraftPreview ? directoryAppRowRef : undefined}
              highlighted={aiDraftPreview}
              reviewBadge={reviewBadgeFor("Narrowed to this training team by default — confirm that's the right directory scope for new hires.")}
            >
              <ToggleChipGroup options={DIRECTORY_APP_OPTIONS} values={directoryApp} onValuesChange={setDirectoryApp} />
            </SettingsFieldRow>
          </div>
        </section>
      ) : app.id === "screen-pop" ? (
        <section>
          <SectionHeader>Screen Pop settings</SectionHeader>
          <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
            <SettingsFieldRow label="Always Take Focus" reviewBadge={<ReleaseTag release="27.2" jira="AW-60819" />}>
              <Switch size="sm" checked={screenPopAlwaysStealFocus} onCheckedChange={setScreenPopAlwaysStealFocus} aria-label="Screen Pop: Always Take Focus" />
            </SettingsFieldRow>
          </div>
        </section>
      ) : null;

    nodePages.push([
      `app:${app.id}`,
      <>
        <NodeHeader
          ref={isQueueReview ? queueCounterRowRef : undefined}
          highlighted={isQueueReview}
          reviewBadge={isQueueReview ? reviewBadgeFor("Trainees may not need live Queue Counter visibility yet — confirm before enabling for this cohort.") : undefined}
          crumb={groupLabel}
          title={app.label}
          right={
            app.toggleKey ? (
              <VisibilitySwitch
                checked={!off}
                onChange={(v) => setApps((prev) => ({ ...prev, [app.toggleKey!]: v }))}
                onLabel="Available to agents"
                offLabel="Off for agents"
                ariaLabel={`Make ${app.label} available to agents`}
              />
            ) : (
              <AlwaysOnPill />
            )
          }
        />
        {off && (
          <HiddenNote>
            {app.label}{app.tabs ? " and its tabs" : ""} won't appear in Agent Workspace. Its settings stay editable and apply again if it's turned back on.
          </HiddenNote>
        )}
        {appSettings}
        {app.tabs && (
          <ChildRows
            title="Tabs"
            rows={app.tabs.map((t) => ({
              id: t.id,
              label: t.label,
              visible: isTabVisible(app.id, t.id),
              onVisibleChange: (v: boolean) => setTabVisibility(app.id, t.id, v),
              onOpen: () => selectNode(`app:${app.id}/${t.id}`),
              disabled: off,
            }))}
          />
        )}
        {!app.tabs && !appSettings && (
          <EmptySettings>
            No individual settings for {app.label} yet. As Desktop Profiles adds controls for this app, they'll live here.
          </EmptySettings>
        )}
      </>,
    ]);

    for (const t of app.tabs ?? []) {
      const visible = isTabVisible(app.id, t.id);
      const key = `${app.id}/${t.id}`;
      const governed =
        key === "settings/login-voice" ? <LoginVoicePreferencesTab /> : key === "settings/av-notifications" ? <AVNotificationsTab /> : key === "settings/display-keyboard" ? <DisplayKeyboardTab /> : null;
      const tabContent = governed ? (
        <section>
          <SectionHeader>Settings</SectionHeader>
          {governed}
        </section>
      ) : key === "search/interactions" ? (
        <section>
          <SectionHeader>Settings</SectionHeader>
          <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
            <SettingsFieldRow label="Digital Contact Preview" reviewBadge={<ReleaseTag release="27.1" jira="AW-64046" />}>
              <Select options={DIGITAL_CONTACT_PREVIEW_OPTIONS} value={digitalContactPreview} onValueChange={setDigitalContactPreview} className="w-[220px]" />
            </SettingsFieldRow>
          </div>
        </section>
      ) : key === "directory/agents" || key === "directory/teams" ? (
        <section>
          <SectionHeader>Settings</SectionHeader>
          <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
            <SettingsFieldRow label="Unavailable Status" align="start" reviewBadge={<ReleaseTag release="27.2" jira="AW-67205" />}>
              <div className="flex flex-col gap-1.5">
                <ToggleChipGroup options={UNAVAILABLE_STATUS_OPTIONS} values={unavailableStatusDisplay} onValuesChange={setUnavailableStatusDisplay} />
                <span className="text-[11px] leading-4 text-lyra-fg-secondary">
                  Neither shows a generic "Unavailable". Applies to both Agents and Teams.
                </span>
              </div>
            </SettingsFieldRow>
          </div>
        </section>
      ) : (
        <EmptySettings>
          {app.id === "settings"
            ? "Nothing to configure here beyond whether agents see this tab."
            : `No individual settings for ${t.label} yet. As Desktop Profiles adds controls for this tab, they'll live here.`}
        </EmptySettings>
      );

      nodePages.push([
        `app:${key}`,
        <>
          <NodeHeader
            crumb={`${groupLabel} › ${app.label}`}
            title={t.label}
            titleTag={key === "settings/av-notifications" ? <ReleaseTag release="27.2" jira="AW-60814" /> : undefined}
            right={
              <VisibilitySwitch
                checked={visible}
                onChange={(v) => setTabVisibility(app.id, t.id, v)}
                onLabel="Tab visible to agents"
                offLabel="Tab hidden from agents"
                ariaLabel={`Show the ${t.label} tab to agents`}
                tag={app.id === "settings" ? <ReleaseTag release="27.2" jira="AW-35954" /> : undefined}
              />
            }
          />
          {off ? (
            <HiddenNote>{app.label} is off for agents, so this tab won't appear either way. Its settings stay editable.</HiddenNote>
          ) : !visible ? (
            <HiddenNote>Hidden from agents. These settings still apply; agents just can't see or change them. Agent Access returns as set when the tab is shown.</HiddenNote>
          ) : null}
          <TabHiddenContext.Provider value={off || !visible}>{tabContent}</TabHiddenContext.Provider>
        </>,
      ]);
    }
  }

  /* ── Assigned Teams (edit mode only) ── */
  const [assignedTeamIds, setAssignedTeamIds] = useState<string[]>(initialAssignedTeamIds);
  const [teamsSearch, setTeamsSearch] = useState("");
  const [selectedForRemoval, setSelectedForRemoval] = useState<string[]>([]);
  const [addTeamOpen, setAddTeamOpen] = useState(false);

  useEffect(() => {
    onTeamsChange?.(assignedTeamIds);
    // Only the ids themselves matter to a parent tracking the count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignedTeamIds]);

  const assignedTeams = assignedTeamIds
    .map((id) => AVAILABLE_TEAMS.find((t) => t.id === id))
    .filter((t): t is TeamRow => !!t)
    .filter((t) => t.name.toLowerCase().includes(teamsSearch.toLowerCase()));

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-lyra-bg-surface-shell">
      <AppShellHeader />
      <ContentArea>
          <AdminShell
            storageKeyPrefix="create-desktop-profile-preview"
            navTitle=""
            navItems={navItems}
            defaultLeftPinned
            roundedContent
            showPageHeader
            pageTitle={mode === "edit" ? "Update Desktop Profile" : "Create Desktop Profile"}
            pageBreadcrumb={onCancel ? { label: "Desktop Profiles", onClick: onCancel } : undefined}
            pageActions={
              mode === "edit" ? (
                <>
                  {onOpenAssistant && (
                    <Button variant="outline" className="gap-1.5" onClick={onOpenAssistant}>
                      <AiIcon className="h-4 w-4" />
                      Ask AI
                    </Button>
                  )}
                  <Button variant="outline" onClick={onCancel}>
                    Cancel
                  </Button>
                  <Button onClick={onSave}>Save</Button>
                </>
              ) : (
                <>
                  {onOpenAssistant && (
                    <Button variant="outline" className="gap-1.5" onClick={onOpenAssistant}>
                      <AiIcon className="h-4 w-4" />
                      Ask AI
                    </Button>
                  )}
                  {guidedCreate && (
                    <div role="radiogroup" aria-label="Setup view" className="flex h-9 items-center rounded-lyra-sm border border-lyra-border-default p-0.5">
                      {(["ai", "editor"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          role="radio"
                          aria-checked={setupMode === m}
                          onClick={() => (m === "ai" && draftItems ? backToReview() : setSetupMode(m))}
                          className={cn(
                            "flex h-full items-center gap-1.5 rounded-[5px] px-3 text-[13px] transition-colors",
                            setupMode === m ? "bg-lyra-bg-active-subtle font-medium text-lyra-fg-active-strong" : "text-lyra-fg-secondary hover:text-lyra-fg-default"
                          )}
                        >
                          {m === "ai" ? (
                            <>
                              <Sparkles className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                              AI setup
                            </>
                          ) : (
                            "Editor"
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                  <Button variant="outline" onClick={onCancel}>
                    Cancel
                  </Button>
                  {!(guidedCreate && setupMode === "ai") && <Button onClick={handleCreate}>Create</Button>}
                </>
              )
            }
          >
            <div ref={scrollRef} className="flex flex-1 flex-col overflow-y-auto">
              {guidedCreate && setupMode === "ai" && (
                <AiGuidedSetup
                  phase={setupPhase}
                  setPhase={setSetupPhase}
                  targets={setupTargets}
                  items={draftItems}
                  setItems={setDraftItems}
                  profileName={profileName}
                  setProfileName={setProfileName}
                  description={description}
                  setDescription={setDescription}
                  onOpenEditor={openEditor}
                  onCreate={handleCreate}
                  requestChanges={(text) => wantedChanges(text).map(([t, v]) => ({ label: t.label, to: v }))}
                  nudge={createNudge}
                />
              )}
              <div className={guidedCreate && setupMode === "ai" ? "hidden" : "contents"}>
              {guidedCreate && draftItems && draftItems.length > 0 && (
                <div className="mx-6 mt-4 flex items-center gap-3 rounded-lyra-md border border-lyra-border-active bg-lyra-bg-active-subtle px-4 py-2.5">
                  <Sparkles className="h-4 w-4 flex-shrink-0 text-lyra-fg-active-strong" strokeWidth={2} aria-hidden="true" />
                  <p className="lyra-body-sm m-0 flex-1 text-lyra-fg-default">
                    <span className="font-medium">
                      {draftChanges} AI change{draftChanges === 1 ? "" : "s"}
                    </span>
                    {" · "}
                    {draftPending > 0 ? (
                      <span className="font-medium text-lyra-status-warning-strong">
                        {draftPending} decision{draftPending === 1 ? "" : "s"} left
                      </span>
                    ) : (
                      "all decisions made"
                    )}
                    <span className="text-lyra-fg-secondary"> · Marked with ✦ in the tree</span>
                  </p>
                  <Button variant="outline" size="sm" onClick={backToReview}>
                    Back to review
                  </Button>
                </div>
              )}
              {aiDraftPreview && (
                <div className="mx-6 mt-4 flex items-start gap-3 rounded-lyra-md border border-lyra-border-active bg-lyra-bg-active-subtle px-4 py-3">
                  <AiIcon className="mt-0.5 h-5 w-5 flex-shrink-0" />
                  <div className="flex flex-1 flex-col gap-2">
                    <p className="lyra-body-md-emphasis text-lyra-fg-default">
                      Agent-drafted profile — 3 items need your review
                    </p>
                    <p className="lyra-body-sm max-w-[560px] text-lyra-fg-secondary">
                      Drafted for the "New Employee Training" cohort uploaded in Team
                      Management. Everything else was set with high confidence — these
                      three are policy calls worth a quick look before you create it.
                    </p>
                    <div className="mt-1 flex flex-wrap gap-2">
                      <button
                        onClick={() => jumpToReviewItem("queue-counter")}
                        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
                      >
                        <Chip color="orange" variant="subtle">Queue Counter access</Chip>
                      </button>
                      <button
                        onClick={() => jumpToReviewItem("outbound-calling")}
                        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
                      >
                        <Chip color="orange" variant="subtle">Outbound Calling permissions</Chip>
                      </button>
                      <button
                        onClick={() => jumpToReviewItem("directory-app")}
                        className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
                      >
                        <Chip color="orange" variant="subtle">Directory App scope</Chip>
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {/* Sticky so Settings / Assigned Teams stay in reach however
               * far down a long node page the admin scrolls. */}
              <TabList className="sticky top-0 z-10 bg-lyra-bg-surface-base px-6">
                <Tab active={tab === "settings"} onClick={() => setTab("settings")}>
                  Settings
                </Tab>
                {mode === "edit" && (
                  <Tab active={tab === "teams"} onClick={() => setTab("teams")}>
                    Assigned Teams
                  </Tab>
                )}
              </TabList>

          <TabPanel active={tab === "settings"} className="flex flex-col gap-5 px-6 py-5">
            <div className="flex gap-6">
              <Input
                label="Desktop Profile Name"
                placeholder="Text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-[280px]"
              />
              <Input
                label="Description"
                placeholder="Text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-[420px]"
              />
            </div>

            {/* ── Tree navigation (proto/settings-tree) ──
             * Left: Ask AI + search + the tree. Right: the selected node's
             * page. The left column sticks under the tab row so the tree
             * stays in reach while a long page scrolls. */}
            <div className="flex items-start gap-6">
              <aside className="sticky top-[60px] flex max-h-[calc(100vh-190px)] w-[240px] flex-shrink-0 flex-col gap-3 overflow-y-auto pb-4 pr-1">
                <AiAssistPanel propose={proposeChanges} onApplied={(applied) => applied[0] && selectNode(applied[0].nodeId)} />
                <SettingsTree groups={markedTreeGroups} selectedId={selectedNode} onSelect={selectNode} />
              </aside>
              <div ref={nodePagesRef} className="min-w-0 flex-1">
                {nodePages.map(([id, page]) => (
                  <div key={id} data-node={id} className={id === selectedNode ? "flex flex-col gap-5" : "hidden"}>
                    {guidedCreate && draftItems && (
                      <DraftNodeNote items={draftItems.filter((i) => i.nodeId === id)} ops={draftOps} />
                    )}
                    {page}
                  </div>
                ))}
              </div>
            </div>
          </TabPanel>

          {mode === "edit" && (
            <TabPanel active={tab === "teams"} className="flex flex-col gap-4 px-6 py-6">
              <div className="flex items-center justify-between">
                <span className="text-[16px] font-bold leading-6 text-lyra-fg-default">
                  {assignedTeamIds.length} Teams
                </span>
                <div className="flex items-center gap-2">
                  <SearchInput
                    aria-label="Search for Teams"
                    placeholder="Search for Teams"
                    value={teamsSearch}
                    onValueChange={setTeamsSearch}
                    className="w-[220px]"
                  />
                  <Button
                    variant="ghost"
                    className="gap-1.5"
                    disabled={selectedForRemoval.length === 0}
                    onClick={() => {
                      setAssignedTeamIds((prev) => prev.filter((id) => !selectedForRemoval.includes(id)));
                      setSelectedForRemoval([]);
                    }}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                    Remove Teams
                  </Button>
                  {/* "outline" reads as the secondary action here — Save is
                   * this page's one primary ("default") button, and this
                   * shouldn't compete with it. */}
                  <Button variant="outline" onClick={() => setAddTeamOpen(true)}>
                    Add Teams
                  </Button>
                </div>
              </div>

              <div className="flex flex-col rounded-lyra-sm border border-lyra-border-subtle">
                <div className="lyra-label flex items-center gap-4 border-b border-lyra-border-subtle bg-lyra-bg-surface-container-subtle px-4 py-2 text-lyra-fg-secondary">
                  <span className="w-4" />
                  <span className="flex-1">Name</span>
                  <span className="w-[140px]">Assigned Users</span>
                  <span className="w-[100px]">Status</span>
                  <span className="w-[60px] text-right">Action</span>
                </div>
                {assignedTeams.length === 0 ? (
                  <div className="px-4 py-10 text-center text-[14px] text-lyra-fg-secondary">
                    No teams assigned yet. Add the new-hire cohort&apos;s team to give them
                    access to this profile.
                  </div>
                ) : (
                  assignedTeams.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-4 border-t border-lyra-border-subtle px-4 py-2.5 first:border-t-0"
                    >
                      <Checkbox
                        checked={selectedForRemoval.includes(t.id)}
                        onCheckedChange={() =>
                          setSelectedForRemoval((prev) =>
                            prev.includes(t.id) ? prev.filter((x) => x !== t.id) : [...prev, t.id]
                          )
                        }
                      />
                      <span className="flex-1 text-[14px] text-lyra-fg-default">{t.name}</span>
                      <span className="w-[140px] text-[14px] text-lyra-fg-default">{t.assignedUsers}</span>
                      <span className="w-[100px] text-[14px]">
                        <StatusCell status={t.status} />
                      </span>
                      <span className="flex w-[60px] justify-end">
                        <button
                          onClick={() => setAssignedTeamIds((prev) => prev.filter((id) => id !== t.id))}
                          aria-label={`Remove ${t.name}`}
                          className="flex h-7 w-7 items-center justify-center rounded-lyra-xs text-lyra-fg-secondary hover:bg-lyra-state-hover hover:text-lyra-status-critical-strong"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </span>
                    </div>
                  ))
                )}
              </div>

              <AddTeamModal
                open={addTeamOpen}
                excludeIds={assignedTeamIds}
                onCancel={() => setAddTeamOpen(false)}
                onConfirm={(ids) => {
                  setAssignedTeamIds((prev) => [...prev, ...ids]);
                  setAddTeamOpen(false);
                }}
              />
            </TabPanel>
          )}
              </div>
            </div>
          </AdminShell>
      </ContentArea>

    </div>
  );
}
