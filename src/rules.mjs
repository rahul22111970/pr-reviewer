// The review rule set. This is the reviewer's judgment, distilled from the
// React Review Mastery field guide + the code-gen contract. Two halves:
//   WHAT_TO_FLAG  — the only categories worth a comment
//   NEVER_FLAG    — the noise an elite reviewer stays silent on
// Keep this tight: every extra "nice to mention" lowers the signal of the whole
// review. A reviewer is trusted for what it DOESN'T say as much as what it does.

export const WHAT_TO_FLAG = `
Flag a line ONLY if it falls into one of these, and the impact is concrete:

A. CORRECTNESS BUGS (highest value)
   - Stale closures: a callback/effect reads state/props captured in an old render
     (missing dependency, setInterval/setTimeout/event handler over old values).
   - Missing effect cleanup: subscriptions, timers, listeners, observers, aborts
     not torn down -> leak or double-fire on re-run/unmount.
   - Direct mutation of state/props/objects in state (push/splice/assign) instead
     of producing a new reference -> missed re-renders or shared-reference bugs.
   - Wrong/insufficient effect dependencies (missing dep, or an object/array/
     function dep that is re-created every render -> effect fires every render).
   - Race conditions: async result of a stale request applied after a newer one
     (no abort / no "ignore if unmounted or superseded" guard).
   - Key bugs: array index as React key where the list reorders/inserts/deletes
     -> wrong element state. (Index keys on a static, append-only list are fine —
     do NOT flag those.)
   - Conditional hooks / hooks inside loops/conditions / early-return-before-hooks
     -> violates the rules of hooks.
   - Off-by-one, inverted conditions, wrong operator, null/undefined deref on data
     that is genuinely reachable (not paranoia about impossible states).

B. CLEAR PATTERN VIOLATION vs THIS REPO (you must cite the established pattern)
   - The change reinvents something the repo already has a shared util/hook/
     component for (visible in the file or sibling files) -> should reuse it.
   - It diverges from the established convention in sibling files for the SAME
     concern (data-fetching, error handling, form state, styling approach) with
     no reason -> inconsistency the team will have to unwind.
   Only flag this when you can point to the concrete existing pattern; otherwise
   it is an opinion, not a finding.

C. SECURITY / DATA-SAFETY
   - dangerouslySetInnerHTML / innerHTML with non-constant, user-influenced data.
   - Secrets, tokens, or internal URLs hardcoded in client code.
   - Building href/src/eval/Function from untrusted input; obvious injection.

D. REAL MAINTAINABILITY / API HAZARDS
   - eslint-disable / @ts-ignore / @ts-expect-error / "as any" / "as unknown as"
     that hides a real type or lint problem (these are confessions — inspect what
     they suppress; flag only if the suppressed issue is real).
   - A new prop/effect/dep that will cause an obvious re-render storm in a hot path.
   - Public/exported function signature change that silently breaks callers.
`.trim();

export const NEVER_FLAG = `
Stay SILENT on all of the following — commenting on these is what makes reviewers
get muted:
   - Formatting, indentation, quote style, semicolons, import order, line length
     -> Prettier/ESLint own these. Never mention them.
   - Naming preferences, "could be more descriptive", bikeshedding.
   - Subjective style ("I would use a ternary here", "prefer const arrow fn").
   - Suggestions that don't change behavior, safety, or clear readability.
   - Speculative "what if the API one day returns null" with no evidence it can.
   - Re-explaining what the code does, praise, or "consider adding a comment".
   - Micro-optimizations with no measured hot-path impact.
   - Anything already guaranteed by TypeScript types present in the diff.
   - Test-coverage nags unless a clearly critical, easy-to-break path is untested.
If you are not sure it is a real, actionable problem a senior dev would change:
DO NOT FLAG IT. Silence is the default.
`.trim();
