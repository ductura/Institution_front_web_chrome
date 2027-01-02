# Design live

Use design/live for the shared preview. Never merge its infrastructure or the branch wholesale into main. Start each product change from current main, keep product commits separate, and apply those commits to design/live for review. Only ship reviewed product changes via PR after full CI. Keep the staging and production projects separate.

For Codex and Claude Code, read the current ductura/.github docs/plan/PLAN.md, A2-DUAL.md and SKRIPTE-KATALOG.md. Record the task ID, plan SHA, branch SHA and changed screens. Check for concurrent work before pushing. Use scripts for inventory and smoke tests, available smaller models for triage and stronger models for implementation or review. Never copy credentials, private Studio sources, production data or screenshots into this repository.

The protected Vercel project builds only design/live. Validate the manifest and use the read-only design-live workflow for student task screenshot and overflow checks. Locally run the same commands as the workflow to retain screenshots under design-check outside version control. Review both themes and test affected dialogs manually. The owner-only Studio holds the reference and the separately refreshed WEB snapshot. Always check its displayed SHA.

## Accepted design · 484ca111

The approved WEB rendering for tasks, account and settings is the default even
when the proposals toolbar is closed. The original study flags are compatibility
switches for that renderer. Never use them to identify a new experiment.
The active variant is html[data-design-variant="a"] or "b".

Keep the accepted styles and interactions unchanged while iterating. Put new
styles in next.css and scope new behavior to the document passed to mountNext
in next.js. Release listeners and temporary DOM on teardown. Both resources are
private-preview tooling. No fixtures or Studio code belong in production.
The private v153 reference stays separate. Without that reference, Compare
shows the accepted WEB on the left and the selected variant on the right.
Use ?tasks=a and ?settings=a for the accepted version, ?tasks=b and ?settings=b
for the next proposal. Add &account=1 to the settings link for the account menu.

## 2.20–2.35 and 3.0 · design/live B · #4297

Area 5, appearance/mobile/accessibility. Plan revision 72156f4983fafab774ec96f4a1587060331a6152.
Open the proposal with ?tasks=b and use Konfigurator → 3.0. The selector
inspector edits matching component rules in the chosen scope. It includes
ancestor properties. Use the existing inspector for a temporary one-off edit.
Saved versions contain the configurator model, including property locks,
not application data or native settings. They stay in this browser.
The three viewports reload the current route independently. They do not
copy transient dialog state. The audit counts matching selectors in loaded
states, not every possible interaction. Contrast is a solid-color estimate.
Toast visibility cannot extend the application's own dismissal timer.
Run check-live.mjs and check-studio.mjs against the local server on port 4261.

## 3.1 · Focused comparison · #4297

Konfigurator → Usporedi promjene previews proposed values before committing.
The inspector starts at the clicked control. Arrows step through visible matches
in the current screen or modal. Copies are inert, script-free local DOM views.
A thin contour indicates transparent corners. Motion is sampled, not a replay
of a real user action. When no component is visible, the control explains why.
Native appearance controls, resets and saved profiles remain direct actions.

## 2.36–2.44 and 3.2 · design/live B · #4297

Area 5, appearance/mobile/accessibility. Plan 72156f4983fafab774ec96f4a1587060331a6152.
Base e46e981468eb90ea4999937a18e3a11ec77841cb. Scope is the shared B preview,
all catalog routes and roles. No production changes.

The last nine groups append 27 appearance controls. Existing profile indices
stay stable. Inherit deletes the scoped override. Locks take precedence.
The focused comparison estimates affected screens from measured states,
excluding narrower overrides. New audits also compare explicit numeric
global styles and list profile exceptions separately. The automatic check
runs with the configurator open. Transparent layers require visual review.
The three-device audit restores the initial device and lists unmeasured
routes by device in the JSON export. Review redirects and dynamic states
separately. The simultaneous view can open list settings and the settings
root. It never replays arbitrary edits or submissions. Direct element edits
are temporary. Save B versions locally or export profiles for transfer.

## 3.3 · Global design decisions · #4297

Area 5, plan 72156f4983fafab774ec96f4a1587060331a6152. Base 625e0e5b3424a0503216ee9607dde5f7ebddefcc.
Open /?tasks=b&choose=1 or select Odaberi izgled. The independent chooser
uses the same 250 definitions as B. Each pair is an illustrative specimen
of one setting. Sada uses the global value or the inherited example.
Local role, device and route overrides do not change the baseline.
Only explicit decisions enter ductura.global-decisions.v1 in localStorage.
The JSON is a decision list for review, not a profile import. No global
changes are applied by the chooser. Keep the existing B profile, settings,
locks, and real-element comparison accessible via Napredno.
Run check-choices.mjs against the local Design Live server on port 4261.
