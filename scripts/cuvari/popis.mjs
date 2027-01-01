// The one list of guard tests: tests that read a whole tree or a list, so a change
// elsewhere can fail them and `vitest related` cannot see it (.github#383).
// `pnpm cuvari` runs them; test/unit/cuvari.test.js fails when a test that walks
// files is on neither list. Paths from the repository root, globs allowed.

export const CUVARI = [
  // src/client
  "src/client/{no-direct-api,device-forget,replay-compatibility}.test.ts",
  "src/client/{comment-bank-one-route,server,declaration,deadline-request-routes,registry-config,mentorship-requests}.test.ts",
  // packages
  "packages/app/src/host/**/{no-direct-api,mounting}.test.ts",
  "packages/app/src/host/{no-middle-dot,teacher-student-border,addresses,vitest-projects}.test.ts",
  "packages/app/src/host/zagreb-clock.guard.test.ts",
  "packages/app/src/host/teacher/n09/input-channel.test.ts",
  "packages/app/src/{service-worker,not-found-title,e2e-theme-guard}.test.ts",
  "packages/app/src/host/editor/{font-scale,evidence-protocol}.test.ts",
  "packages/app/src/host/editor/source-notebook/note-links-stay.test.ts",
  "packages/app/src/host/editor/input-trace/input-trace.production.test.ts",
  "packages/app/src/host/shared/submitted-file-map/mounts.test.ts",
  "packages/app/src/host/editor/pm-devtools/pm-devtools.production.test.ts",
  "packages/app/src/host/editor/{sealed-self-note/sealed-self-note,rules/rules,mentor/MentorCard,work/consult/ConsultPanel}.test.ts",
  "packages/app/src/host/institution/{milestone-template/milestone-template,mentor-workload/mentor-workload,work-template/work-template,thesis-overview/thesis-overview}.test.ts",
  "packages/app/src/host/teacher/{hidden-names-routes,rubric/rubric,work/rubric/rubric-marks,n10/focus-ring}.test.ts",
  "packages/app/src/host/student/submission/{summary/dictated-text,declaration/step-ports}.test.ts",
  "packages/app/src/host/settings/offered-settings.dom.test.ts",
  "packages/app/src/host/public/landing/landing-csp.test.ts",
  "packages/editor-core/src/editor/foreign-steps.test.ts",
  "packages/ui/src/fonts/dyslexia.test.ts",
  "packages/lekta/{ductura,tests}/{adapteri,mreza-zatvorena,pin,uvozi,citation-empty-fields,citation-tools-findings,citation-tools-golden,measurements-tripwire}.test.ts",
  "catalog/src/coverage.test.ts",
  // src/components
  "src/components/editor/rhythm/no-direct-api.test.ts",
  "src/components/editor/mentor/working-criteria/WorkingCriteria.student.test.ts",
  "src/components/editor/addons/addons.test.tsx",
  "src/components/shell/logout-native-follow.test.ts",
  // texts of the interface
  "scripts/forbidden-terms/{ui-text,bez-izmisljeno,scan}.test.ts",
  "src/components/{editor/{revision-view,SidePanels},summary/ProcessSummaryView,teacher/{WorkLanguageCard,WorkLanguageExceptionCard},student/access-log-view}.test.ts",
  "packages/app/src/host/public/how-it-works/copy.test.ts",
  // node --test
  "test/unit/{cuvari,nacrt-ui,ci-local,ci-impact,ci-lockfile,pw-shard-plan,sistem-dijelovi,e2e-povezano}.test.js",
  "test/unit/{filename-casing,gitattributes,secrets-tracked,vitest-cache-isolation,staging-smoke,server-contracts-ci,server-contract-diff}.test.js",
  "test/unit/{lekta-popis,tekst-lint,crta-lint,token-report}.test.js",
  "scripts/uzor-zivo/pravila.test.mjs",
  "scripts/css-uzora/{ogradi,stablo}.test.mjs",
  "scripts/{fakultet-lint,mrtvi-kod}/lint.test.mjs",
  "scripts/uzor-kopija/{gradnja,kopija,pocetak,provjera}.test.mjs",
];

// Walk only a temporary folder they made themselves, or need a browser or a server checkout: not guards.
export const NIJE_CUVAR = [
  "test/unit/{ci-install-deps,lekta-prilagodbe}.test.js",
  "scripts/css-uzora/preglednik/usporedi.test.mjs",
  "e2e/contracts/canonical-server.test.ts",
  // Tests ci.yml itself (about a minute alone); job `test` runs it, and a change of .github/ runs everything.
  "test/unit/ci-ok.test.js",
];
