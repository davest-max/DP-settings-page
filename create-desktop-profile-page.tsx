import * as React from "react";
import { useState, useRef, useEffect } from "react";
import { ArrowDown, ArrowUp, Box, CheckCircle2, GripVertical, MinusCircle, Pin, Trash2, X } from "lucide-react";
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
  ReportAnIssueTab,
} from "./settings-page-tile";
import { AppShellHeader } from "./app-header";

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

interface AppToggleDef {
  key: string;
  label: string;
}

const APPS: AppToggleDef[] = [
  { key: "search", label: "Search" },
  { key: "contact-history", label: "Contact History" },
  { key: "queue-counter", label: "Queue Counter" },
  { key: "schedule", label: "Schedule" },
  { key: "wem", label: "WEM" },
  { key: "launch", label: "Launch" },
  { key: "custom-workspace", label: "Custom Workspace" },
  { key: "reporting", label: "Reporting" },
  { key: "conversations", label: "Internal Chat" },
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

/** Small "which release" marker for settings that are still capability
 * work in Jira rather than shipped — lets a reviewer see at a glance what
 * the restructure is making room for. */
function ReleaseTag({ release }: { release: string }) {
  return (
    <span className="rounded-lyra-xs bg-lyra-bg-active-subtle px-1.5 py-px text-[10px] font-semibold leading-4 text-lyra-fg-active-strong">
      {release}
    </span>
  );
}

/* A setting that belongs to one app, nested directly under that app's
 * row. Indented label, but the control column lands at the exact same x
 * as `SettingsFieldRow`'s (40px inset + 196px label = 16px + 220px), so
 * every control on the page still lines up. Disabled (dimmed, inert)
 * while its parent app is switched off — there's nothing to configure
 * for an app agents won't have. */
const SubSettingRow = React.forwardRef<
  HTMLDivElement,
  {
    label: string;
    children: React.ReactNode;
    tag?: React.ReactNode;
    hint?: string;
    disabled?: boolean;
    align?: "center" | "start";
    reviewBadge?: React.ReactNode;
    highlighted?: boolean;
  }
>(({ label, children, tag, hint, disabled, align = "center", reviewBadge, highlighted }, ref) => (
  <div
    ref={ref}
    className={cn(
      "flex gap-6 border-t border-lyra-border-subtle py-2.5 pl-10 pr-4",
      align === "center" ? "items-center" : "items-start",
      highlighted && "bg-lyra-bg-active-subtle ring-1 ring-inset ring-lyra-border-active"
    )}
  >
    <div className={cn("flex w-[196px] flex-shrink-0 flex-col gap-0.5", disabled && "opacity-50")}>
      <span className="flex items-center gap-2 text-[13px] font-medium leading-5 text-lyra-fg-default">
        {label}
        {tag}
        {reviewBadge}
      </span>
      {hint && <span className="text-[11px] leading-4 text-lyra-fg-secondary">{hint}</span>}
    </div>
    <div
      aria-disabled={disabled || undefined}
      className={cn("flex flex-1 items-center", disabled && "pointer-events-none opacity-50")}
    >
      {children}
    </div>
  </div>
));
SubSettingRow.displayName = "SubSettingRow";

/** A divider inside the Apps list separating switchable apps from the
 * always-available core ones. */
function AppsGroupLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="border-t border-lyra-border-subtle bg-lyra-bg-surface-container-subtle px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-lyra-fg-secondary">
      {children}
    </div>
  );
}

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
 * footprint as the up/down arrows beside it so the row doesn't grow;
 * filled + accent-colored when pinned so pinned items scan as a set. */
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
  const action = pinned ? `Unpin ${label}` : `Pin ${label}`;
  return (
    <Tooltip content={pinned ? "Unpin" : "Pin"} placement="top" asLabel disabled={disabled}>
      <button
        type="button"
        disabled={disabled}
        aria-pressed={pinned}
        aria-label={action}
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
          <ReleaseTag release="27.2" />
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
  const [tab, setTab] = useState<"settings" | "teams" | "settings-page">(initialTab);

  /* Defaults reflect this build's one demo scenario — an AI agent
   * drafting a profile for a newly-uploaded new-hire cohort (see
   * `DesktopProfilesDemo`) — rather than a blank form, since that's what
   * this page now exists to preview. */
  const [profileName, setProfileName] = useState("New Employee Training");
  const [description, setDescription] = useState(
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
  /* AW-67205 (27.2) — which parts of an unavailable agent's status the
   * Directory app's Agents/Teams lists show. The ticket hasn't decided
   * between one all-or-nothing control and independent ones, so this
   * prototypes the independent version: neither selected = the generic
   * "Unavailable" label. */
  const [unavailableStatusDisplay, setUnavailableStatusDisplay] = useState<string[]>(["code", "timer"]);
  /* AW-61857 (27.2) — items pinned for agents by default in each menu. */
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

  function jumpToReviewItem(key: ReviewItemKey) {
    setPendingReviewJump(key);
    setTab("settings");
  }

  // Runs after the "settings" tab has actually mounted (TabPanel unmounts
  // inactive tabs entirely), so the target row's ref is guaranteed to
  // exist by the time this scrolls to it — whether or not a tab switch
  // was needed to get there.
  useEffect(() => {
    if (!pendingReviewJump || tab !== "settings") return;
    reviewItemRefs[pendingReviewJump].current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setPendingReviewJump(null);
  }, [pendingReviewJump, tab]);

  /* ── General tab sections, for the "Jump to" bar ── */
  const workspaceSectionRef = useRef<HTMLElement>(null);
  const appsSectionRef = useRef<HTMLElement>(null);
  const menuSectionRef = useRef<HTMLElement>(null);
  const voiceSectionRef = useRef<HTMLElement>(null);
  const digitalSectionRef = useRef<HTMLElement>(null);
  const contactSectionRef = useRef<HTMLElement>(null);
  const generalSections = [
    { key: "workspace", label: "Workspace Defaults", ref: workspaceSectionRef },
    { key: "apps", label: "Apps", ref: appsSectionRef },
    { key: "menu", label: "Menu Navigation", ref: menuSectionRef },
    { key: "voice", label: "Voice", ref: voiceSectionRef },
    { key: "digital", label: "Digital Channels", ref: digitalSectionRef },
    { key: "contact", label: "Contact Handling", ref: contactSectionRef },
  ];

  /* ── Agent Settings Page deep link ──
   * All 4 sections are always on the page now (see the "settings-page"
   * `TabPanel` below) — a caller naming one via
   * `initialSettingsPageInnerTab` gets scrolled to it rather than
   * switched to it, same mechanics as `pendingReviewJump` above. */
  const [pendingSettingsPageJump, setPendingSettingsPageJump] = useState(
    initialSettingsPageInnerTab ?? null
  );
  const loginVoiceSectionRef = useRef<HTMLDivElement>(null);
  const avNotificationsSectionRef = useRef<HTMLDivElement>(null);
  const displayKeyboardSectionRef = useRef<HTMLDivElement>(null);
  const reportIssueSectionRef = useRef<HTMLDivElement>(null);
  const settingsPageSectionRefs: Record<
    NonNullable<typeof initialSettingsPageInnerTab>,
    React.RefObject<HTMLDivElement | null>
  > = {
    "login-voice": loginVoiceSectionRef,
    "av-notifications": avNotificationsSectionRef,
    "display-keyboard": displayKeyboardSectionRef,
    "report-issue": reportIssueSectionRef,
  };

  useEffect(() => {
    if (!pendingSettingsPageJump || tab !== "settings-page") return;
    settingsPageSectionRefs[pendingSettingsPageJump].current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
    setPendingSettingsPageJump(null);
  }, [pendingSettingsPageJump, tab]);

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
                  <Button variant="outline" onClick={onCancel}>
                    Cancel
                  </Button>
                  <Button onClick={() => onCreate?.({ name: profileName, description })}>Create</Button>
                </>
              )
            }
          >
            <div className="flex flex-1 flex-col overflow-y-auto">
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
              {/* Sticky so General / Agent Settings Page / Assigned Teams stay
               * in reach however far down a long tab the admin scrolls. */}
              <TabList className="sticky top-0 z-10 bg-lyra-bg-surface-base px-6">
                <Tab active={tab === "settings"} onClick={() => setTab("settings")}>
                  General
                </Tab>
                <Tab active={tab === "settings-page"} onClick={() => setTab("settings-page")}>
                  Agent Settings Page
                </Tab>
                {mode === "edit" && (
                  <Tab active={tab === "teams"} onClick={() => setTab("teams")}>
                    Assigned Teams
                  </Tab>
                )}
              </TabList>

          <TabPanel active={tab === "settings"} className="flex flex-col gap-6 px-6 py-6">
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

            {/* ── Jump to section ──
             * The General tab now carries six sections; this keeps any one
             * of them a click away instead of a long scroll. */}
            <nav aria-label="Jump to section" className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-medium text-lyra-fg-secondary">Jump to</span>
              {generalSections.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => s.ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="rounded-full border border-lyra-border-subtle px-3 py-1 text-[12px] leading-4 text-lyra-fg-action transition-colors hover:bg-lyra-state-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus"
                >
                  {s.label}
                </button>
              ))}
            </nav>

            {/* ── Workspace Defaults ── */}
            <section ref={workspaceSectionRef} className="scroll-mt-14">
              <SectionHeader>Workspace Defaults</SectionHeader>
              <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
                <SettingsFieldRow label="Agent Version">
                  <Select
                    options={AGENT_VERSION_OPTIONS}
                    value={agentVersion}
                    onValueChange={setAgentVersion}
                    className="w-[220px]"
                  />
                </SettingsFieldRow>
                <SettingsFieldRow label="Default Screen Size">
                  <Select
                    options={SCREEN_SIZE_OPTIONS}
                    value={screenSize}
                    onValueChange={setScreenSize}
                    className="w-[220px]"
                  />
                </SettingsFieldRow>
              </div>
            </section>

            {/* ── Apps ──
             * Restructure prototype: every setting that only matters to one
             * app lives directly under that app's row, instead of in a
             * catch-all "Additional Settings" section. Switching an app off
             * dims its settings with it. Apps agents always have
             * (Directory, Screen Pop) sit in their own group with no
             * switch, but follow the same nesting pattern — so each new
             * Desktop Profiles capability has an obvious home. */}
            <section ref={appsSectionRef} className="scroll-mt-14">
              <SectionHeader>Apps</SectionHeader>
              <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
                {APPS.map((app) => {
                  const isReviewItem = aiDraftPreview && app.key === "queue-counter";
                  return (
                    <React.Fragment key={app.key}>
                      <SettingsFieldRow
                        label={app.label}
                        ref={isReviewItem ? queueCounterRowRef : undefined}
                        highlighted={isReviewItem}
                        reviewBadge={
                          isReviewItem ? (
                            <ReviewBadge note="Trainees may not need live Queue Counter visibility yet — confirm before enabling for this cohort." />
                          ) : undefined
                        }
                      >
                        <Switch
                          size="sm"
                          checked={apps[app.key]}
                          onCheckedChange={(v) => setApps((prev) => ({ ...prev, [app.key]: v }))}
                          aria-label={app.label}
                        />
                      </SettingsFieldRow>
                      {app.key === "search" && (
                        <SubSettingRow
                          label="Digital Contact Preview"
                          hint="Interactions tab"
                          tag={<ReleaseTag release="27.1" />}
                          disabled={!apps.search}
                        >
                          <Select
                            options={DIGITAL_CONTACT_PREVIEW_OPTIONS}
                            value={digitalContactPreview}
                            onValueChange={setDigitalContactPreview}
                            className="w-[220px]"
                            disabled={!apps.search}
                          />
                        </SubSettingRow>
                      )}
                    </React.Fragment>
                  );
                })}

                <AppsGroupLabel>Always available</AppsGroupLabel>
                <SettingsFieldRow label="Directory">
                  <span className="lyra-body-sm text-lyra-fg-secondary">Always on</span>
                </SettingsFieldRow>
                <SubSettingRow
                  label="Search Filters"
                  align="start"
                  ref={aiDraftPreview ? directoryAppRowRef : undefined}
                  highlighted={aiDraftPreview}
                  reviewBadge={
                    aiDraftPreview ? (
                      <ReviewBadge note="Narrowed to this training team by default — confirm that's the right directory scope for new hires." />
                    ) : undefined
                  }
                >
                  <ToggleChipGroup
                    options={DIRECTORY_APP_OPTIONS}
                    values={directoryApp}
                    onValuesChange={setDirectoryApp}
                  />
                </SubSettingRow>
                <SubSettingRow
                  label="Unavailable Status"
                  hint={'Neither shows a generic "Unavailable"'}
                  tag={<ReleaseTag release="27.2" />}
                >
                  <ToggleChipGroup
                    options={UNAVAILABLE_STATUS_OPTIONS}
                    values={unavailableStatusDisplay}
                    onValuesChange={setUnavailableStatusDisplay}
                  />
                </SubSettingRow>
                <SettingsFieldRow label="Screen Pop">
                  <span className="lyra-body-sm text-lyra-fg-secondary">Always on</span>
                </SettingsFieldRow>
                <SubSettingRow
                  label="Always Take Focus"
                  hint="Within the contact in focus"
                  tag={<ReleaseTag release="27.2" />}
                >
                  <Switch
                    size="sm"
                    checked={screenPopAlwaysStealFocus}
                    onCheckedChange={setScreenPopAlwaysStealFocus}
                    aria-label="Screen Pop: Always Take Focus"
                  />
                </SubSettingRow>
              </div>
            </section>

            {/* ── Menu Navigation ── (AW-61857: ordering + pinning) */}
            <section ref={menuSectionRef} className="scroll-mt-14">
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

            {/* ── Voice ── */}
            <section ref={voiceSectionRef} className="scroll-mt-14">
              <SectionHeader>Voice</SectionHeader>
              <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
                <SettingsFieldRow
                  label="Outbound Calling"
                  align="start"
                  ref={aiDraftPreview ? outboundCallingRowRef : undefined}
                  highlighted={aiDraftPreview}
                  reviewBadge={
                    aiDraftPreview ? (
                      <ReviewBadge note="Trainees may not be ready for Transfer or Elevation yet — confirm which outbound actions this cohort should have." />
                    ) : undefined
                  }
                >
                  <ToggleChipGroup
                    options={OUTBOUND_CALLING_OPTIONS}
                    values={outboundCalling}
                    onValuesChange={setOutboundCalling}
                  />
                </SettingsFieldRow>
                <SettingsFieldRow label="Show Caller Phone Number">
                  <Switch
                    size="sm"
                    checked={showCallerPhoneNumber}
                    onCheckedChange={setShowCallerPhoneNumber}
                    aria-label="Show Caller Phone Number"
                  />
                </SettingsFieldRow>
              </div>
            </section>

            {/* ── Digital Channels ── */}
            <section ref={digitalSectionRef} className="scroll-mt-14">
              <SectionHeader>Digital Channels</SectionHeader>
              <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
                <SettingsFieldRow
                  label="Agent-to-Patron Typing Indicators"
                  reviewBadge={<ReleaseTag release="27.2" />}
                >
                  <Switch
                    size="sm"
                    checked={typingIndicators}
                    onCheckedChange={setTypingIndicators}
                    aria-label="Agent-to-Patron Typing Indicators"
                  />
                </SettingsFieldRow>
              </div>
            </section>

            {/* ── Contact Handling ── */}
            <section ref={contactSectionRef} className="scroll-mt-14">
              <SectionHeader>Contact Handling</SectionHeader>
              <div className="flex flex-col rounded-b-lyra-sm border border-lyra-border-subtle">
                <SettingsFieldRow label="Closed Contact Confirmation">
                  <Switch
                    size="sm"
                    checked={closedContactConfirmation}
                    onCheckedChange={setClosedContactConfirmation}
                    aria-label="Closed Contact Confirmation"
                  />
                </SettingsFieldRow>
                <SettingsFieldRow label="Unassign & Dismiss Assignments">
                  <Switch
                    size="sm"
                    checked={unassignDismissAssignments}
                    onCheckedChange={setUnassignDismissAssignments}
                    aria-label="Unassign & Dismiss Assignments"
                  />
                </SettingsFieldRow>
              </div>
            </section>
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

          {/* ── Agent Settings Page (AW-35954) ──
           * Admin-facing show/hide + lock control over the agent's own
           * Settings app, mirroring that app's real sub-tabs (Login &
           * Voice Preferences, A/V Notifications, Display & Keyboard),
           * plus a 4th, "Report an Issue". Reuses the governance
           * components from settings-page-tile.tsx rather than
           * duplicating them, so the two stay in sync.
           *
           * A peer top-level tab next to General/Assigned Teams. Its own
           * 4 areas are stacked sections (`SectionHeader` + content),
           * same pattern as General's own App Visibility/Menu
           * Navigation/Additional Settings — not a second tab bar or
           * sub-nav, so there's only ever one level of tab-switching on
           * this page. A deep link naming one section (see
           * `initialSettingsPageInnerTab`) scrolls to it on mount rather
           * than switching to it, since every section is always visible. */}
          <TabPanel active={tab === "settings-page"} className="flex flex-col gap-6 px-6 py-6">
            <section ref={loginVoiceSectionRef} className="scroll-mt-14">
              <SectionHeader>Login & Voice Preferences</SectionHeader>
              <LoginVoicePreferencesTab />
            </section>
            <section ref={avNotificationsSectionRef} className="scroll-mt-14">
              <SectionHeader>A/V Notifications</SectionHeader>
              <AVNotificationsTab />
            </section>
            <section ref={displayKeyboardSectionRef} className="scroll-mt-14">
              <SectionHeader>Display & Keyboard</SectionHeader>
              <DisplayKeyboardTab />
            </section>
            <section ref={reportIssueSectionRef} className="scroll-mt-14">
              <SectionHeader>Report an Issue</SectionHeader>
              <ReportAnIssueTab />
            </section>
          </TabPanel>
            </div>
          </AdminShell>
      </ContentArea>

    </div>
  );
}
