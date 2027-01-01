# Design live

Use design/live for the shared preview. Never merge its infrastructure or the branch wholesale into main. Start each product change from current main, keep product commits separate, and apply those commits to design/live for review. Only ship reviewed product changes via PR after full CI. Keep the staging and production projects separate.

For Codex and Claude Code, read the current ductura/.github docs/plan/PLAN.md, A2-DUAL.md and SKRIPTE-KATALOG.md. Record the task ID, plan SHA, branch SHA and changed screens. Check for concurrent work before pushing. Use scripts for inventory and smoke tests, available smaller models for triage and stronger models for implementation or review. Never copy credentials, private Studio sources, production data or screenshots into this repository.

The protected Vercel project builds only design/live. Validate the manifest and use the read-only design-live workflow for student task screenshot and overflow checks. Locally run the same commands as the workflow to retain screenshots under design-check outside version control. Review both themes and test affected dialogs manually. The owner-only Studio holds the reference and the separately refreshed WEB snapshot. Always check its displayed SHA.
