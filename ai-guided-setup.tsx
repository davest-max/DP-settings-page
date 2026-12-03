import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Loader2, Sparkles } from "lucide-react";
import { cn, Button, Input, Select, type SelectOption } from "../lyra-ui/src";

/* ── AI-guided profile setup (proto/ai-guided-setup) ──
 *
 * Three ways into one draft:
 *   Describe → Draft profile → (AI working) → Review → Create
 *   Describe → Guide me → question steps (pre-filled by AI) → Review → Create
 *   Editor (the settings tree) — reachable from anywhere via the header
 *   switch, editing the same values.
 *
 * The page owns every setting; this file only reads them through
 * `SetupTarget`s and writes through `set`. The draft records what AI (or
 * the admin, from here) changed and why, so the editor can mark those
 * nodes and the review can list them. There is deliberately no "accept
 * all" — every decision AI flags needs an explicit answer before create.
 *
 * Scripted for the POC: `buildDraft` reads keywords, not a model. */

export interface SetupTarget {
  label: string;
  nodeId: string;
  kind: "tab" | "toggle";
  value: boolean;
  set: (v: boolean) => void;
}

export type DraftStatus = "applied" | "decide" | "decided" | "reverted";

export interface DraftDecision {
  question: string;
  yes: string;
  no: string;
}

export interface DraftItem {
  label: string;
  nodeId: string;
  kind: "tab" | "toggle";
  from: boolean;
  to: boolean;
  reason: string;
  status: DraftStatus;
  by: "ai" | "you";
  decision?: DraftDecision;
}

export type SetupPhase = "describe" | "drafting" | "guided" | "review";

/* ── Helpers shared with the editor ── */

export function valueText(kind: "tab" | "toggle", v: boolean) {
  return kind === "tab" ? (v ? "Visible" : "Hidden") : v ? "On" : "Off";
}

export function prettyLabel(label: string) {
  return label.replace(/ tab \((Settings|Search|Directory|WEM|Internal Chat|Schedule)\)$/, " tab");
}

export function draftGroup(nodeId: string) {
  if (nodeId.startsWith("channel:")) return "Channels";
  if (nodeId.startsWith("app:settings/")) return "What agents can change";
  if (nodeId.startsWith("app:")) return "Apps";
  return "Other";
}
const GROUP_ORDER = ["Channels", "Apps", "What agents can change", "Other"];

export const isLiveChange = (i: DraftItem) => (i.status === "applied" || i.status === "decided") && i.to !== i.from;
export const pendingCount = (items: DraftItem[]) => items.filter((i) => i.status === "decide").length;
export const changeCount = (items: DraftItem[]) => items.filter((i) => isLiveChange(i) || i.status === "decide").length;

/** Tree marker for a node: "decide" wins over "changed". */
export function draftMark(items: DraftItem[] | null, nodeId: string): "decide" | "changed" | undefined {
  if (!items) return undefined;
  const here = items.filter((i) => i.nodeId === nodeId);
  if (here.some((i) => i.status === "decide")) return "decide";
  if (here.some(isLiveChange)) return "changed";
  return undefined;
}

/** All the ways the admin changes a drafted value, kept in one place so
 * the review, the guided steps and the editor's notes agree. */
export function useDraftOps(
  items: DraftItem[] | null,
  setItems: React.Dispatch<React.SetStateAction<DraftItem[] | null>>,
  targets: SetupTarget[]
) {
  const find = (label: string) => targets.find((t) => t.label === label);
  const patch = (label: string, fn: (i: DraftItem) => DraftItem) =>
    setItems((prev) => (prev ? prev.map((i) => (i.label === label ? fn(i) : i)) : prev));

  return {
    /** An answer in guided setup or a request in review. */
    setValue(label: string, v: boolean, reason = "You set this") {
      const t = find(label);
      if (!t) return;
      t.set(v);
      const existing = items?.find((i) => i.label === label);
      if (existing) {
        patch(label, (i) =>
          i.decision
            ? { ...i, to: v, status: "decided" }
            : v === i.from
              ? { ...i, status: "reverted" }
              : { ...i, to: v, status: "applied" }
        );
      } else if (v !== t.value) {
        const item: DraftItem = { label, nodeId: t.nodeId, kind: t.kind, from: t.value, to: v, reason, status: "applied", by: "you" };
        setItems((prev) => [...(prev ?? []), item]);
      }
    },
    decide(label: string, v: boolean) {
      find(label)?.set(v);
      patch(label, (i) => ({ ...i, to: v, status: "decided" }));
    },
    revert(label: string) {
      const item = items?.find((i) => i.label === label);
      if (!item) return;
      find(label)?.set(item.from);
      patch(label, (i) => ({ ...i, status: "reverted" }));
    },
    redo(label: string) {
      const item = items?.find((i) => i.label === label);
      if (!item) return;
      find(label)?.set(item.to);
      patch(label, (i) => ({ ...i, status: i.decision ? "decided" : "applied" }));
    },
  };
}
type DraftOps = ReturnType<typeof useDraftOps>;

/* ── The scripted "model" ── */

interface Rule {
  label: string;
  to: boolean;
  reason: string;
  decision?: DraftDecision;
}

const DIGITAL_RE = /digital|chat|email|e-mail|messag|whatsapp|sms|text/;
const VOICE_RE = /voice|call|phone|inbound|outbound/;

function rulesFor(text: string): { rules: Rule[]; name: string } {
  const t = text.toLowerCase();
  const digital = DIGITAL_RE.test(t);
  const voice = VOICE_RE.test(t);
  const trainee = /new[\s-]?hire|train|trainee|onboard|first \d+ days/.test(t);
  const senior = /tier ?2|senior|escalat|supervisor|lead|expert/.test(t);
  const rules: Rule[] = [];
  const nameParts: string[] = [];

  if (trainee) {
    nameParts.push("New Hire Training");
    rules.push(
      {
        label: "Outbound Calling (all call types)",
        to: false,
        reason: "Trainees in similar profiles take inbound contacts only.",
        decision: { question: "Should new hires be able to place outbound calls?", yes: "Allow", no: "Keep off" },
      },
      {
        label: "Queue app",
        to: false,
        reason: "A live queue view can pressure new agents; most training profiles hide it.",
        decision: { question: "Show the live queue to new hires?", yes: "Show", no: "Hide" },
      },
      { label: "Reporting app", to: false, reason: "Not used by similar training profiles." },
      { label: "WEM app", to: true, reason: "Trainees need their schedule, evaluations and coaching sessions." },
      { label: "Screen Pop: Always Take Focus", to: true, reason: "Keeps new hires on the customer record when a contact arrives." },
      { label: "Agent Skills tab (Settings)", to: false, reason: "Trainees don't manage their own skills yet." }
    );
  }
  if (digital && !voice) {
    nameParts.push("Digital Channels");
    rules.push(
      { label: "Outbound Calling (all call types)", to: false, reason: "Digital-only teams don't place calls." },
      { label: "Show Caller Phone Number", to: false, reason: "No calls, so no caller number to show." },
      { label: "Login & Voice Preferences tab (Settings)", to: false, reason: "Voice preferences don't apply to this team." },
      ...(/whatsapp/.test(t)
        ? [{ label: "WhatsApp channel", to: true, reason: "Your description mentions WhatsApp." }]
        : [
            {
              label: "WhatsApp channel",
              to: false,
              reason: "WhatsApp is off in most of your profiles.",
              decision: { question: "Does this team handle WhatsApp?", yes: "Turn on", no: "Keep off" },
            },
          ]),
      {
        label: "Unassign & Dismiss Assignments",
        to: true,
        reason: "Digital agents often juggle several conversations; this lets them hand one back.",
        decision: { question: "Can agents unassign and dismiss digital contacts?", yes: "Allow", no: "Don't allow" },
      }
    );
  }
  if (voice && !digital) {
    nameParts.push("Voice");
    for (const c of ["Email", "Webchat", "WhatsApp", "SMS"]) {
      rules.push({ label: `${c} channel`, to: false, reason: "Your description only mentions calls." });
    }
  }
  if (senior) {
    nameParts.unshift("Tier 2 Escalations");
    rules.push(
      { label: "Custom Workspace app", to: true, reason: "Escalation agents in similar profiles use custom tools." },
      { label: "WEM app", to: true, reason: "Leads review evaluations and coaching sessions." },
      { label: "Reporting app", to: true, reason: "Escalation teams watch their own numbers." }
    );
  }
  return { rules, name: nameParts.length ? nameParts.join(" – ") : "New Desktop Profile" };
}

function buildDraft(text: string, targets: SetupTarget[]) {
  const { rules, name } = rulesFor(text);
  const seen = new Set<string>();
  const items: DraftItem[] = [];
  for (const r of rules) {
    if (seen.has(r.label)) continue;
    seen.add(r.label);
    const t = targets.find((x) => x.label === r.label);
    if (!t) continue;
    if (!r.decision && t.value === r.to) continue;
    items.push({
      label: r.label,
      nodeId: t.nodeId,
      kind: t.kind,
      from: t.value,
      to: r.to,
      reason: r.reason,
      status: r.decision ? "decide" : "applied",
      by: "ai",
      decision: r.decision,
    });
  }
  const trimmed = text.trim().replace(/\s+/g, " ");
  return { items, name, description: trimmed.length > 120 ? `${trimmed.slice(0, 117)}…` : trimmed };
}

/* ── Shared bits ── */

function AiMark({ className }: { className?: string }) {
  return <Sparkles className={cn("h-3.5 w-3.5 flex-shrink-0 text-lyra-fg-active-strong", className)} strokeWidth={2} aria-label="Set by AI" />;
}

function ChoiceButton({
  selected,
  onClick,
  children,
  recommended,
}: {
  selected?: boolean;
  onClick: () => void;
  children: React.ReactNode;
  recommended?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-lyra-sm border px-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lyra-border-focus",
        selected
          ? "border-lyra-border-active bg-lyra-bg-active-subtle font-medium text-lyra-fg-active-strong"
          : "border-lyra-border-default bg-lyra-bg-surface-base text-lyra-fg-default hover:bg-lyra-state-hover"
      )}
    >
      {selected && <Check className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden="true" />}
      {children}
      {recommended && <span className="text-[11px] font-normal text-lyra-fg-secondary">· recommended</span>}
    </button>
  );
}

/** One flagged decision: the question, both answers, AI's pick marked. */
export function DecisionCard({ item, ops, compact }: { item: DraftItem; ops: DraftOps; compact?: boolean }) {
  if (!item.decision) return null;
  const answered = item.status === "decided";
  return (
    <div className={cn("flex flex-col gap-2", !compact && "rounded-lyra-sm bg-lyra-bg-surface-base px-3 py-2.5")}>
      <p className="lyra-body-sm-emphasis m-0 text-lyra-fg-default">{item.decision.question}</p>
      <p className="lyra-body-sm m-0 flex items-start gap-1.5 text-lyra-fg-secondary">
        <AiMark className="mt-0.5" />
        {item.reason}
      </p>
      <div className="flex flex-wrap gap-2">
        {[true, false].map((v) => (
          <ChoiceButton
            key={String(v)}
            selected={answered && item.to === v}
            recommended={!answered && item.to === v}
            onClick={() => ops.decide(item.label, v)}
          >
            {v ? item.decision!.yes : item.decision!.no}
          </ChoiceButton>
        ))}
      </div>
    </div>
  );
}

/** AI changes on one tree node, shown at the top of that node's page in
 * the editor: the same reasons, decisions and Revert as the review. */
export function DraftNodeNote({ items, ops }: { items: DraftItem[]; ops: DraftOps }) {
  const shown = items.filter((i) => i.status !== "reverted");
  if (!shown.length) return null;
  return (
    <div className="flex flex-col gap-3 rounded-lyra-sm border border-lyra-border-active bg-lyra-bg-active-subtle px-4 py-3">
      {shown.map((i) =>
        i.status === "decide" ? (
          <div key={i.label} className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-lyra-status-warning-strong">Needs your decision</span>
            <DecisionCard item={i} ops={ops} compact />
          </div>
        ) : (
          <div key={i.label} className="flex items-start gap-2 text-[13px] leading-5">
            <AiMark className="mt-[3px]" />
            <span className="flex-1 text-lyra-fg-default">
              <span className="font-medium">
                {i.by === "you" ? "You" : i.status === "decided" ? "You decided" : "AI"}: {prettyLabel(i.label)} {valueText(i.kind, i.to)}.
              </span>{" "}
              <span className="text-lyra-fg-secondary">{i.reason}</span>
            </span>
            <button type="button" onClick={() => ops.revert(i.label)} className="flex-shrink-0 text-[13px] text-lyra-fg-action hover:underline">
              Revert
            </button>
          </div>
        )
      )}
    </div>
  );
}

/* ── Guided setup questions ── */

interface Question {
  id: string;
  prompt: string;
  /** Multi-select chips, one per target. */
  chips?: { label: string; text: string }[];
  /** Yes/No over one target. */
  single?: { label: string; yes: string; no: string };
  /** Virtual "Voice" chip: several voice settings at once. */
  voiceChip?: boolean;
}

const VOICE_LABELS = ["Outbound Calling (all call types)", "Show Caller Phone Number", "Login & Voice Preferences tab (Settings)"];
const CHANNEL_CHIPS = ["Email", "Webchat", "WhatsApp", "SMS"].map((c) => ({ label: `${c} channel`, text: c }));

function questionsFor(step: number, targets: SetupTarget[], val: (l: string) => boolean): Question[] {
  if (step === 1) {
    const voiceOn = val("Outbound Calling (all call types)") || val("Show Caller Phone Number");
    const digitalOn = CHANNEL_CHIPS.some((c) => val(c.label));
    return [
      { id: "channels", prompt: "Which channels do they handle?", chips: CHANNEL_CHIPS, voiceChip: true },
      ...(voiceOn
        ? [
            { id: "outbound", prompt: "Do they place outbound calls?", single: { label: "Outbound Calling (all call types)", yes: "Yes", no: "No" } },
            { id: "caller", prompt: "Show the caller's phone number?", single: { label: "Show Caller Phone Number", yes: "Yes", no: "No" } },
          ]
        : []),
      ...(digitalOn
        ? [
            { id: "typing", prompt: "Show customers when the agent is typing?", single: { label: "Agent-to-Patron Typing Indicators", yes: "Yes", no: "No" } },
            { id: "unassign", prompt: "Can agents unassign and dismiss digital contacts?", single: { label: "Unassign & Dismiss Assignments", yes: "Yes", no: "No" } },
          ]
        : []),
    ];
  }
  if (step === 2) {
    return [
      {
        id: "apps",
        prompt: "Which apps do they need?",
        chips: targets.filter((t) => t.label.endsWith(" app")).map((t) => ({ label: t.label, text: t.label.replace(/ app$/, "") })),
      },
      { id: "focus", prompt: "Bring the customer record to the front when a contact arrives?", single: { label: "Screen Pop: Always Take Focus", yes: "Yes", no: "No" } },
    ];
  }
  return [
    {
      id: "tabs",
      prompt: "Which Settings tabs can agents open?",
      chips: targets.filter((t) => t.nodeId.startsWith("app:settings/")).map((t) => ({ label: t.label, text: prettyLabel(t.label).replace(/ tab$/, "") })),
    },
    { id: "closed", prompt: "Ask agents to confirm before closing a contact?", single: { label: "Closed Contact Confirmation", yes: "Yes", no: "No" } },
  ];
}

const STEPS = ["Who it's for", "Channels", "Apps", "What agents can change", "Review"];

/* ── Main component ── */

export interface AiGuidedSetupProps {
  phase: SetupPhase;
  setPhase: (p: SetupPhase) => void;
  targets: SetupTarget[];
  items: DraftItem[] | null;
  setItems: React.Dispatch<React.SetStateAction<DraftItem[] | null>>;
  profileName: string;
  setProfileName: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  onOpenEditor: (nodeId?: string) => void;
  onCreate: () => void;
  /** Matches "hide X, turn on Y" against settings — the page's scripted AI. */
  requestChanges: (text: string) => { label: string; to: boolean }[];
  /** Bumped by the page when Create is tried with decisions left. */
  nudge: number;
}

const EXAMPLES = [
  "New-hire voice agents in their first 30 days. Inbound only, they still need their schedule and coaching.",
  "Digital-only team handling chat, email and SMS.",
  "Tier 2 escalations on voice and email.",
];

const START_FROM: SelectOption[] = [
  { value: "defaults", label: "Organization defaults" },
  { value: "Desktop Profile TEST", label: "Desktop Profile TEST" },
  { value: "PPE_Agent", label: "PPE_Agent" },
];
const TEAMS: SelectOption[] = [
  { value: "none", label: "Not yet" },
  { value: "New Hire Training", label: "New Hire Training" },
  { value: "Digital Support", label: "Digital Support" },
  { value: "Escalations", label: "Escalations" },
];

export function AiGuidedSetup(props: AiGuidedSetupProps) {
  const { phase, setPhase, targets, items, setItems, profileName, setProfileName, description, setDescription, onOpenEditor, onCreate, requestChanges, nudge } = props;
  const ops = useDraftOps(items, setItems, targets);
  const val = (label: string) => targets.find((t) => t.label === label)?.value ?? false;

  const [brief, setBrief] = useState("");
  const [briefError, setBriefError] = useState("");
  const [startFrom, setStartFrom] = useState("defaults");
  const [team, setTeam] = useState("none");
  const [progress, setProgress] = useState(0);
  const [step, setStep] = useState(1);
  const [ask, setAsk] = useState("");
  const [askNote, setAskNote] = useState("");
  const [decisionError, setDecisionError] = useState(false);
  const decisionsRef = useRef<HTMLDivElement>(null);

  const pending = items ? pendingCount(items) : 0;

  const draftingSteps = [
    "Read your description",
    startFrom === "defaults" ? "Compared with 2 similar profiles (PPE_Agent, Desktop Profile TEST)" : `Started from ${startFrom}`,
    team !== "none" ? `Checked ${team}'s skills and channels` : "Checked which channels your organization uses",
    "Chose apps and what agents can change",
    "Flagged what needs your decision",
  ];

  useEffect(() => {
    if (phase !== "drafting") return;
    if (progress >= draftingSteps.length) {
      setPhase("review");
      return;
    }
    const t = setTimeout(() => setProgress((p) => p + 1), 550);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, progress]);

  // Create was tried (here or from the header) with decisions left.
  useEffect(() => {
    if (!nudge) return;
    setDecisionError(true);
    requestAnimationFrame(() => decisionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, [nudge]);
  useEffect(() => {
    if (pending === 0) setDecisionError(false);
  }, [pending]);

  function start(next: "drafting" | "guided") {
    if (!brief.trim()) {
      setBriefError("Describe who this profile is for first.");
      return;
    }
    // Starting over: put back everything the last draft changed.
    for (const i of items ?? []) {
      if (i.status !== "reverted") targets.find((t) => t.label === i.label)?.set(i.from);
    }
    const fromValue = (label: string) => {
      const prev = items?.find((i) => i.label === label && i.status !== "reverted");
      return prev ? prev.from : val(label);
    };
    const base = targets.map((t) => ({ ...t, value: fromValue(t.label) }));
    const d = buildDraft(brief, base);
    d.items.forEach((i) => targets.find((t) => t.label === i.label)?.set(i.to));
    setItems(d.items);
    setProfileName(d.name);
    setDescription(d.description);
    setDecisionError(false);
    if (next === "drafting") {
      setProgress(0);
      setPhase("drafting");
    } else {
      setStep(1);
      setPhase("guided");
    }
  }

  function tryCreate() {
    if (pending > 0) {
      setDecisionError(true);
      decisionsRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    onCreate();
  }

  function submitAsk() {
    const text = ask.trim();
    if (!text) return;
    const changes = requestChanges(text);
    if (!changes.length) {
      setAskNote("Couldn't match that to a setting. Try naming an app, tab or channel, like \"hide the Information tab\".");
      return;
    }
    changes.forEach((c) => ops.setValue(c.label, c.to, `You asked: "${text}"`));
    setAskNote(`Made ${changes.length} change${changes.length === 1 ? "" : "s"}.`);
    setAsk("");
  }

  /* ── Describe ── */
  if (phase === "describe") {
    return (
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5 px-6 py-8">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 flex items-center gap-2 text-[20px] font-semibold leading-7 text-lyra-fg-default">
            <Sparkles className="h-5 w-5 text-lyra-fg-active-strong" strokeWidth={2} aria-hidden="true" />
            Who is this profile for?
          </h2>
          <p className="lyra-body-md m-0 text-lyra-fg-secondary">
            Describe the agents. AI drafts the profile and asks you about anything it isn't sure of. Nothing is saved until you create it.
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <textarea
            value={brief}
            onChange={(e) => {
              setBrief(e.target.value);
              setBriefError("");
            }}
            rows={4}
            aria-label="Who is this profile for?"
            placeholder="New-hire voice agents in their first 30 days. Inbound only, they still need their schedule…"
            className={cn(
              "w-full resize-none rounded-lyra-sm border bg-lyra-bg-control px-3 py-2.5 text-[14px] leading-6 text-lyra-fg-default placeholder:text-lyra-fg-disabled focus:outline-none",
              briefError ? "border-lyra-status-warning-strong" : "border-lyra-border-default focus:border-lyra-border-active"
            )}
          />
          {briefError && <p className="m-0 text-[13px] text-lyra-status-warning-strong">{briefError}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {EXAMPLES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => {
                  setBrief(e);
                  setBriefError("");
                }}
                className="max-w-full truncate rounded-full border border-lyra-border-default px-3 py-1 text-[12px] text-lyra-fg-secondary hover:bg-lyra-state-hover hover:text-lyra-fg-default"
              >
                {e.split(".")[0]}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-1">
            <span className="lyra-body-sm text-lyra-fg-secondary">Start from</span>
            <Select options={START_FROM} value={startFrom} onValueChange={setStartFrom} />
          </div>
          <div className="flex flex-col gap-1">
            <span className="lyra-body-sm text-lyra-fg-secondary">For team (optional)</span>
            <Select options={TEAMS} value={team} onValueChange={setTeam} />
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 pt-2">
          <button type="button" onClick={() => onOpenEditor()} className="flex items-center gap-1 text-[13px] text-lyra-fg-action hover:underline">
            Set it up myself in the editor
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
          </button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => start("guided")}>
              Guide me
            </Button>
            <Button className="gap-1.5" onClick={() => start("drafting")}>
              <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              Draft profile
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 text-[12px] leading-5 text-lyra-fg-secondary">
          <p className="m-0"><span className="font-medium text-lyra-fg-default">Guide me</span> asks a few questions, each pre-filled by AI with its reason.</p>
          <p className="m-0"><span className="font-medium text-lyra-fg-default">Draft profile</span> fills in everything at once for you to review.</p>
        </div>
      </div>
    );
  }

  /* ── Drafting ── */
  if (phase === "drafting") {
    return (
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-4 px-6 py-10">
        <h2 className="m-0 text-[18px] font-semibold text-lyra-fg-default">Drafting your profile…</h2>
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {draftingSteps.map((s, i) => (
            <li
              key={s}
              className={cn(
                "flex items-center gap-2 text-[14px]",
                i < progress ? "text-lyra-fg-default" : i === progress ? "text-lyra-fg-active-strong" : "text-lyra-fg-disabled"
              )}
            >
              {i < progress ? (
                <Check className="h-4 w-4 text-lyra-status-success-strong" strokeWidth={2.25} aria-hidden="true" />
              ) : i === progress ? (
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
              ) : (
                <span className="h-4 w-4" aria-hidden="true" />
              )}
              {s}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  /* ── Guided ── */
  if (phase === "guided") {
    const questions = questionsFor(step, targets, val);
    return (
      <div className="flex w-full gap-8 px-6 py-6">
        <ol className="m-0 flex w-[200px] flex-shrink-0 list-none flex-col gap-1 p-0">
          {STEPS.map((s, i) => {
            const done = i === 0 || i < step;
            const current = i === step;
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => (i === 0 ? setPhase("describe") : i === 4 ? setPhase("review") : setStep(i))}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-lyra-sm px-2 py-1.5 text-left text-[13px] hover:bg-lyra-state-hover",
                    current ? "font-semibold text-lyra-fg-active-strong" : "text-lyra-fg-default"
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border text-[11px]",
                      current
                        ? "border-lyra-border-active bg-lyra-bg-active-subtle"
                        : done
                          ? "border-transparent bg-lyra-status-success-subtle text-lyra-status-success-strong"
                          : "border-lyra-border-default text-lyra-fg-secondary"
                    )}
                  >
                    {done && !current ? <Check className="h-3 w-3" strokeWidth={2.5} aria-hidden="true" /> : i + 1}
                  </span>
                  {s}
                </button>
              </li>
            );
          })}
          <li className="mt-3 border-t border-lyra-border-subtle px-2 pt-3 text-[12px] leading-5 text-lyra-fg-secondary">
            Every step is already filled in by AI. Change anything, or let AI finish.
          </li>
        </ol>

        <div className="flex min-w-0 max-w-[720px] flex-1 flex-col gap-4">
          <div>
            <h2 className="m-0 text-[18px] font-semibold leading-6 text-lyra-fg-default">{STEPS[step]}</h2>
            <p className="lyra-body-sm m-0 mt-0.5 text-lyra-fg-secondary">Pre-filled from "{brief.length > 90 ? `${brief.slice(0, 87)}…` : brief}"</p>
          </div>

          {questions.map((q) => {
            const labels = q.voiceChip ? [...VOICE_LABELS, ...(q.chips ?? []).map((c) => c.label)] : q.chips ? q.chips.map((c) => c.label) : [q.single!.label];
            const related = (items ?? []).filter((i) => labels.includes(i.label) && i.status !== "reverted");
            const aiNotes = related.filter((i) => i.by === "ai").sort((a, b) => Number(b.status === "decide") - Number(a.status === "decide"));
            const deciding = related.filter((i) => i.status === "decide");
            const aiSet = (label: string) => related.some((i) => i.label === label && i.by === "ai");
            const choose = (label: string, v: boolean) => {
              const item = items?.find((i) => i.label === label);
              if (item?.decision) ops.decide(label, v);
              else if (val(label) !== v) ops.setValue(label, v);
            };
            const voiceOn = val("Outbound Calling (all call types)") || val("Show Caller Phone Number");
            return (
              <div
                key={q.id}
                className={cn(
                  "flex flex-col gap-2.5 rounded-lyra-sm border px-4 py-3.5",
                  deciding.length ? "border-lyra-status-warning-strong" : "border-lyra-border-subtle"
                )}
              >
                <p className="lyra-body-md-emphasis m-0 text-lyra-fg-default">{q.prompt}</p>
                <div className="flex flex-wrap gap-2">
                  {q.voiceChip && (
                    <ChoiceButton selected={voiceOn} onClick={() => VOICE_LABELS.forEach((l) => choose(l, !voiceOn))}>
                      Voice
                    </ChoiceButton>
                  )}
                  {q.chips?.map((c) => (
                    <ChoiceButton key={c.label} selected={val(c.label)} onClick={() => choose(c.label, !val(c.label))}>
                      {c.text}
                      {aiSet(c.label) && <AiMark />}
                    </ChoiceButton>
                  ))}
                  {q.single &&
                    [true, false].map((v) => (
                      <ChoiceButton key={String(v)} selected={val(q.single!.label) === v} onClick={() => choose(q.single!.label, v)}>
                        {v ? q.single!.yes : q.single!.no}
                      </ChoiceButton>
                    ))}
                </div>
                {deciding.length > 0 && (
                  <p className="m-0 text-[12px] font-medium text-lyra-status-warning-strong">
                    AI isn't sure: {deciding.map((i) => i.decision?.question).join(" ")} Pick an answer to confirm.
                  </p>
                )}
                {aiNotes.slice(0, 3).map((i) => (
                  <p key={i.label} className="m-0 flex items-start gap-1.5 text-[12px] leading-5 text-lyra-fg-active-strong">
                    <AiMark className="mt-[3px]" />
                    <span>
                      {prettyLabel(i.label)} {valueText(i.kind, i.to).toLowerCase()}: {i.reason}
                    </span>
                  </p>
                ))}
                <p className="m-0 text-[11px] text-lyra-fg-disabled">
                  Sets {labels.length} setting{labels.length === 1 ? "" : "s"}
                </p>
              </div>
            );
          })}

          <div className="flex items-center justify-between pt-1">
            <Button variant="outline" onClick={() => (step === 1 ? setPhase("describe") : setStep(step - 1))}>
              Back
            </Button>
            <div className="flex gap-2">
              {step < 3 && (
                <Button variant="outline" className="gap-1.5" onClick={() => setPhase("review")}>
                  <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                  Let AI finish the rest
                </Button>
              )}
              <Button onClick={() => (step === 3 ? setPhase("review") : setStep(step + 1))}>Next: {STEPS[step + 1]}</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ── Review ── */
  const all = items ?? [];
  const decisions = all.filter((i) => i.decision && (i.status === "decide" || decisionError));
  const listed = all.filter((i) => i.status !== "decide");
  const grouped = GROUP_ORDER.map((g) => ({ g, rows: listed.filter((i) => draftGroup(i.nodeId) === g) })).filter((x) => x.rows.length);
  const live = all.filter(isLiveChange).length;

  return (
    <div className="mx-auto flex w-full max-w-[860px] flex-col gap-5 px-6 py-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="m-0 text-[18px] font-semibold leading-6 text-lyra-fg-default">Review your draft</h2>
          <p className="lyra-body-sm m-0 mt-0.5 text-lyra-fg-secondary">
            {startFrom === "defaults" ? "Organization defaults" : startFrom}, with {live} change{live === 1 ? "" : "s"}
            {pending ? ` and ${pending} decision${pending === 1 ? "" : "s"} for you` : ""}. Nothing is saved until you create it.
          </p>
        </div>
        <button type="button" onClick={() => setPhase("describe")} className="flex-shrink-0 text-[13px] text-lyra-fg-action hover:underline">
          Start over
        </button>
      </div>

      <div className="flex gap-6">
        <Input label="Desktop Profile Name" value={profileName} onChange={(e) => setProfileName(e.target.value)} className="w-[280px]" />
        <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} className="min-w-0 flex-1" />
      </div>

      {pending > 0 && (
        <div
          ref={decisionsRef}
          className={cn(
            "flex flex-col gap-3 rounded-lyra-sm border bg-lyra-status-warning-subtle px-4 py-3 transition-shadow",
            decisionError ? "border-lyra-status-warning-strong ring-2 ring-lyra-status-warning-strong" : "border-transparent"
          )}
        >
          <div className="flex items-center justify-between">
            <span className="lyra-body-md-emphasis text-lyra-status-warning-strong">Needs your decision ({pending})</span>
            {decisionError && <span className="text-[13px] font-medium text-lyra-status-warning-strong">Answer these before you create the profile.</span>}
          </div>
          {decisions
            .filter((i) => i.status === "decide")
            .map((i) => (
              <DecisionCard key={i.label} item={i} ops={ops} />
            ))}
        </div>
      )}

      {grouped.length > 0 ? (
        <div className="flex flex-col gap-4">
          {grouped.map(({ g, rows }) => (
            <section key={g}>
              <div className="pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-lyra-fg-secondary">{g}</div>
              <div className="flex flex-col rounded-lyra-sm border border-lyra-border-subtle">
                {rows.map((i) => {
                  const reverted = i.status === "reverted";
                  return (
                    <div key={i.label} className="flex items-center gap-4 border-t border-lyra-border-subtle px-4 py-2.5 first:border-t-0">
                      <span className={cn("w-[220px] flex-shrink-0 text-[14px] font-medium", reverted ? "text-lyra-fg-disabled line-through" : "text-lyra-fg-default")}>
                        {prettyLabel(i.label)}
                      </span>
                      <span
                        className={cn(
                          "w-[64px] flex-shrink-0 rounded-full px-2 py-0.5 text-center text-[12px]",
                          reverted ? "bg-lyra-bg-surface-shell text-lyra-fg-disabled" : "bg-lyra-bg-active-subtle text-lyra-fg-active-strong"
                        )}
                      >
                        {valueText(i.kind, reverted ? i.from : i.to)}
                      </span>
                      <span className="flex min-w-0 flex-1 items-start gap-1.5 text-[13px] leading-5 text-lyra-fg-secondary">
                        {i.by === "ai" && !reverted && <AiMark className="mt-[3px]" />}
                        <span>
                          {reverted ? "Reverted to the default." : i.status === "decided" ? `You decided. ${i.reason}` : i.reason}
                        </span>
                      </span>
                      <div className="flex flex-shrink-0 items-center gap-3 text-[13px]">
                        <button type="button" onClick={() => onOpenEditor(i.nodeId)} className="text-lyra-fg-action hover:underline">
                          Show
                        </button>
                        <button
                          type="button"
                          onClick={() => (reverted ? ops.redo(i.label) : ops.revert(i.label))}
                          className="w-[44px] text-left text-lyra-fg-action hover:underline"
                        >
                          {reverted ? "Redo" : "Revert"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <p className="lyra-body-sm m-0 rounded-lyra-sm border border-dashed border-lyra-border-subtle px-4 py-5 text-center text-lyra-fg-secondary">
          Nothing in your description called for changes, so this matches organization defaults. Ask for changes below, or open the editor.
        </p>
      )}

      <div className="flex flex-col gap-1.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={ask}
            onChange={(e) => {
              setAsk(e.target.value);
              setAskNote("");
            }}
            onKeyDown={(e) => e.key === "Enter" && submitAsk()}
            placeholder='Ask for changes, like "also hide the Information tab"'
            aria-label="Ask for changes"
            className="h-9 min-w-0 flex-1 rounded-lyra-sm border border-lyra-border-default bg-lyra-bg-control px-3 text-[13px] text-lyra-fg-default placeholder:text-lyra-fg-disabled focus:border-lyra-border-active focus:outline-none"
          />
          <Button variant="outline" className="gap-1.5" onClick={submitAsk}>
            <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            Apply
          </Button>
        </div>
        {askNote && <p className="m-0 text-[12px] text-lyra-fg-secondary">{askNote}</p>}
      </div>

      <div className="flex items-center justify-between border-t border-lyra-border-subtle pt-4">
        <Button variant="outline" onClick={() => onOpenEditor()}>
          Open in editor
        </Button>
        <Button onClick={tryCreate}>Create profile</Button>
      </div>
    </div>
  );
}
