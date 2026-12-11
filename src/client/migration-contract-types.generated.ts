// Generated subset of Institution_server a62e0db (API 1.24.0).
// WEB-07: remove this supplement when the migration contracts are published.
// HOST-T2: institution.assignment.get from API 1.38.0; the work-language GET is provisional.
// WEB-1604: work.source-notes.get from Institution_server 093f9b7 (API 1.52.0).
// WEB-1302B: student data export routes from Institution_server d92115c (API 1.75.0).
// Faza 3 (WEB-2001, WEB-2002): consultation slots and student mentorship routes from Institution_server 9e67d7ca (API 1.75.0).
// Faza 3 (WEB-2004, WEB-2005): bulk download, submission package and PDF export routes from Institution_server 9e67d7ca (API 1.75.0).
// Faza 3 (WEB-2003): submission withdrawal routes from Institution_server e299665f (API 1.76.0).
// Faza 3 (WEB-2007): work comparison route from Institution_server 7aab1437 (API 1.76.0).
// Faza 3 (WEB-2008): teaching team view from Institution_server 34b0a9a1 (#607, SRV-2007, API 1.78.0).
// LOK-WEB-5: teacher mentorship request routes from Institution_server d8b7fc40 (API 1.79.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-courses.get, institution.assignment-versions.post, institution.config-versions.post, institution.config.get, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.role-confirmation.post, institution.role-revocation.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.work-language.post, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.request-approve.post, mentorship.request-decline.post, notifications.list.get, notifications.read.post, platform.health.get, platform.ready.get, profile.interface-locale.get, profile.interface-locale.post, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-work.get, student.assistant-conversation.get, student.assistant-request.post, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit.post, support.problem-report.post, support.problem-reports.post, teacher.access.get, teacher.assignment-grade.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-students.get, teacher.courses.get, teacher.declaration.get, teacher.fast-path.post, teacher.mentorship.get, teacher.mentorships.get, teacher.receipt-pdf.get, teacher.submission-detail.get, teacher.submissions.get, work.access.get, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export.get, work.imports.confirm.post, work.imports.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.details.patch, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-thresholds.get, work.review.post, work.source-notes.delete, work.source-notes.patch, work.source-notes.post, work.version.get from Institution_server cd62eb73 (API 1.84.0).
// Faza 3: student.course-literature.get, student.source-proof-requests.get, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.literature-seen.put, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put from Institution_server 16cb1f93 (API 1.85.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-versions.post, institution.assignment.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.work-language.post, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-requests.get, notifications.list.get, notifications.read.post, ops.pilot-metrics.get, platform.health.get, platform.ready.get, platform.status.get, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-requirements.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.notice-read.post, student.notice.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit.post, support.problem-report.post, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration.get, teacher.fast-path.post, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.messages.get, work.messages.post, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-thresholds.get, work.return-for-revision.post, work.review.post, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.version.get, work.versions.get from Institution_server 1f2eebc2 (API 1.86.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-versions.post, institution.assignment.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.work-language.post, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-requests.get, notifications.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.pilot-metrics.get, platform.health.get, platform.ready.get, platform.status.get, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-requirements.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.notice-read.post, student.notice.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit.post, support.problem-report.post, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-thresholds.get, work.restore.post, work.return-for-revision.post, work.review.post, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.version.get, work.versions.get from Institution_server 65d286ff (API 1.91.0).
// Faza 3: submission.submit-second.post from Institution_server f309d2d2 (API 1.93.0).
// Faza 3: work.comments.publish-selected.post from Institution_server 0f5aa9aa (API 1.94.0).
// Faza 3: work.interview-notes.post from Institution_server e0835008 (API 1.95.0).
// Faza 3: student.declaration.get, student.declaration.put, teacher.input-rhythm.get, teacher.input-rhythm.put, work.assistant-match.get, work.input-rhythm-setting.get from Institution_server f371e946 (API 1.96.0).
// Faza 3: teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.input-rhythm.delete from Institution_server e0835008 (API 1.95.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-versions.post, institution.assignment.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.work-language.post, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-requests.get, notifications.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.pilot-metrics.get, platform.health.get, platform.ready.get, platform.status.get, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-requirements.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.notice-read.post, student.notice.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit-second.post, submission.submit.post, support.problem-report.post, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-thresholds.get, work.restore.post, work.return-for-revision.post, work.review.post, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.version.get, work.versions.get from Institution_server ffb96c57 (API 1.97.0).
// Faza 3: institution.retention.get, student.declaration.get, student.declaration.put, support.problem-reports.post, teacher.declaration.get from Institution_server 928db7c6 (API 1.110.0).
// Faza 3: profile.self-note-key.get, profile.self-note-key.put, profile.self-note-key-checked.delete, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put from Institution_server 451084cb (API 1.112.0).
// Faza 3 (WEB-NF6-KONZ): work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-slot-close.post, work.consultation-slot-details.get from Institution_server 869800e5 (API 1.113.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-versions.post, institution.assignment.get, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, platform.health.get, platform.ready.get, platform.status.get, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-requirements.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.notice-read.post, student.notice.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.version.get, work.versions.get from Institution_server 869800e5 (API 1.113.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-versions.post, institution.assignment.get, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, platform.health.get, platform.ready.get, platform.status.get, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-requirements.get, student.assignment-submissions.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.notice-read.post, student.notice.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.version.get, work.versions.get from Institution_server 8b6c8268 (API 1.116.0).
// Faza 3: auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-versions.post, institution.assignment.get, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, platform.health.get, platform.ready.get, platform.status.get, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-requirements.get, student.assignment-submissions.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.notice-read.post, student.notice.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-submissions.post, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.version.get, work.versions.get from Institution_server 043da5be (API 1.116.0).
// Faza 3: practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post from Institution_server 879e1ba8 (API 1.121.0).
// Faza 3: institution.assignment-team-setting.put, institution.assignment-team-setting.get, student.work-team.get, student.work-team.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work-team-member.post, student.work-team-contribution.get, teacher.work-team-contribution.get from Institution_server 59e17d83 (API 1.133.0).
// Faza 3: student.assignment-format-rules.get, student.assignment-rubric.get, student.assignment-template.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-template.put, teacher.work-rubric-mark.put, teacher.work-rubric.get, institution.work-template.get, institution.work-template.put from Institution_server 59e17d83 (API 1.133.0).
// Faza 3: student.mentored-assignments.get from Institution_server 1e42edb9 (API 1.135.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post from Institution_server bcd6b12a (API 1.136.0).
// Faza 3: student.assignment-work.get, student.text-check-config.get, teacher.comment-bank.get, teacher.comment-bank.post from Institution_server 1bcc6348 (API 1.137.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.version.get, work.versions.get from Institution_server f59ba6e3 (API 1.137.0).
// Faza 3: teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, student.assignment-code-tests.get from Institution_server 9d00871d (API 1.138.0).
// Faza 3: work.thesis-topic.get, work.thesis-topic.put, work.thesis-topic-decision.post from Institution_server 4b1c71bc (API 1.146.0).
// Faza 3: student.assignments.get, evidence.open.post, student-work.start.post, student-work.works.get, work.version.get from Institution_server 8ea96ad4 (API 1.148.0).
// Faza 3: teacher.questionnaires.get, teacher.questionnaires.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaire-state.post from Institution_server 3fe9d894 (API 1.149.0).
// Faza 3: evidence.open.post, student.qual-materials.get, student.qual-materials.post, student.qual-material.get, student.qual-material.delete, institution.teaching-team-candidates.get from Institution_server 07bbab0e (API 1.150.0).
// Faza 3: institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.thesis-overview.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, teacher.course-assistant.get, teacher.course-assistant.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, work.export-sheet-csv.get, work.thesis-committee.get, work.thesis-committee.put from Institution_server 4629ff36 (API 1.152.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 0f5a3130 (API 1.153.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server ae69151d (API 1.154.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 3133ee5f (API 1.155.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server f3170646 (API 1.157.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 0260a28d (API 1.157.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 0260a28d (API 1.157.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 94a54e3d (API 1.159.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 0b7531ee (API 1.160.0).
// Faza 3: teacher.assignment-late-submission.get, student.assignments.get, student.notice.get, collaboration.comments.post, work.comment-drafts.get from Institution_server cf7e3004 (API 1.165.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 4df3dc1c (API 1.170.0).
// Faza 3: student.submission-confirmation-code.get, teacher.work.submitted-version.get, notifications.messages-and-slots.list.get, mentorship.working-style.get, mentorship.working-style.put from Institution_server baec7835 (API 1.181.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 10ad3e03 (API 1.184.0).
// KR-V4-WEB: evidence.open.post from Institution_server 961f3830 (API 1.195.0).
// KR-V4-WEB: bodies, responses and vectors of the subset synced to Institution_server 92ef337b (contracts 3.0.0, API 1.195.0).
// KR-V4-RESOLUTION: the evidence.commit.post and evidence.replay.post vectors from Institution_server 92ef337b too (the client sends resolution and reads resolutions).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.changes-since-review.get, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 5dc3a3b2 (API 1.195.0).
// Faza 3: cloud-imports.disconnect.post, cloud-imports.providers.get, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post from Institution_server 125f38e8 (API 1.200.0).
// Faza 3: student.practice-feedback.post from Institution_server 4774ffcc (API 1.205.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-rules.get, institution.faculty-rules.post, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.questionnaires.list.get, notifications.read.post, notifications.returned-for-revision.list.get, ops.events.get, ops.pilot-metrics.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.post, student.late-exceptions.get, student.mentored-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review.get, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 3e70cb35 (API 1.207.0).
// Faza 3: teacher.courses.get from Institution_server 8f1384cc (API 1.210.0).
// Faza 3: work.changes-since-review.get from Institution_server 08cd3ec3 (API 1.213.0).
// Faza 3: work.imports.preview.post from Institution_server 5bc6ef4a (API 1.213.0).
// Faza 3: work.changes-since-review-structured.get from Institution_server ac7de790 (API 1.214.0).
// Faza 3: work.submitted-round.get from Institution_server 6c199164 (API 1.215.0).
// Faza 3: teacher.exercise-rubric-publication.put, student.exercise-rubric-publication.get, teacher.exercise-rubric-definition.get from Institution_server a866513c (API 1.217.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 96a67d07 (API 1.234.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 00d612a8 (API 1.239.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit.post, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 0d9ea545 (API 1.240.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 63052c3e (API 1.247.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server b4894303 (API 1.248.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.course.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server f6766bf9 (API 1.249.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.course.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 382fafc0 (API 1.250.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.course.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 382fafc0 (API 1.250.0).
// Faza 3: analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.course.get, student.data-export.get, student.deadline-history.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-passing-rules.get, teacher.course-passing-rules.put, teacher.course-students.get, teacher.courses.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server d74694ad (API 1.251.0).
// Faza 3: work.origin-segments.post, work.origin-segments.get from Institution_server b8d07874 (API 1.257.0).
// Faza 3: addin.pair.post, addin.records.post, analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, csp.report-uri.post, csp.reports.post, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-actions.page.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds-all.get, notifications.muted-kinds-all.put, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, notifications.work-events.list.get, ops.events.get, ops.pilot-metrics.get, ops.sessions-live.get, ops.status.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.addin-link.delete, student.addin-link.get, student.addin-link.post, student.addin-record.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.course.get, student.data-export.get, student.deadline-history.get, student.deadline-request.delete, student.deadline-request.post, student.deadline-requests.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.network-tool-runs.post, support.network-tools.get, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-status-export.get, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-passing-rules.get, teacher.course-passing-rules.put, teacher.course-status-export.get, teacher.course-students.get, teacher.courses.get, teacher.deadline-calendar.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.deadline-request-decision.post, teacher.deadline-requests.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-question-suggestions.post, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestone-versions.compare.get, work.milestone-versions.confirm.post, work.milestone-versions.get, work.milestone-versions.post, work.milestone-versions.share.post, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server eb9355b6 (API 1.265.0).
// Faza 3: addin.pair.post, addin.records.post, analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, course.weekly-plan-material.get, csp.report-uri.post, csp.reports.post, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, infrastructure.permission.get, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-actions.page.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds-all.get, notifications.muted-kinds-all.put, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, notifications.work-events.list.get, ops.app-state.get, ops.app-state.put, ops.events.get, ops.infrastructure-permissions.get, ops.infrastructure-permissions.post, ops.infrastructure-revocations.post, ops.pilot-metrics.get, ops.sessions-live.get, ops.status.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.app-state.get, platform.health.get, platform.ready.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.presence.get, profile.presence.put, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation.get, student.accommodation.put, student.addin-link.delete, student.addin-link.get, student.addin-link.post, student.addin-record.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-literature.get, student.course-weekly-plan.get, student.course.get, student.data-export.get, student.deadline-history.get, student.deadline-request.delete, student.deadline-request.post, student.deadline-requests.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.network-tool-runs.post, support.network-tools.get, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-status-export.get, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-passing-rules.get, teacher.course-passing-rules.put, teacher.course-status-export.get, teacher.course-students.get, teacher.course-week-materials.delete, teacher.course-week-materials.post, teacher.course-week.put, teacher.course-weekly-plan.get, teacher.courses.get, teacher.deadline-calendar.get, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.deadline-request-decision.post, teacher.deadline-requests.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-question-suggestions.post, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestone-versions.compare.get, work.milestone-versions.confirm.post, work.milestone-versions.file-facts.get, work.milestone-versions.get, work.milestone-versions.post, work.milestone-versions.share.post, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 8d204a5b (API 1.270.0).
// Faza 3: addin.pair.post, addin.records.post, analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, course.weekly-plan-material.get, csp.report-uri.post, csp.reports.post, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, infrastructure.metrics.get, infrastructure.permission.get, institution.academic-years.get, institution.acknowledgment.post, institution.admin-actions.get, institution.admin-actions.page.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, me.profile-photo-image.get, me.profile-photo.delete, me.profile-photo.get, me.profile-photo.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.course-announcements.list.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds-all.get, notifications.muted-kinds-all.put, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, notifications.work-events.list.get, ops.alarm-acknowledgments.post, ops.alarms.get, ops.app-state.get, ops.app-state.put, ops.events.get, ops.incident-updates.post, ops.incidents.get, ops.incidents.post, ops.infrastructure-permissions.get, ops.infrastructure-permissions.post, ops.infrastructure-revocations.post, ops.pilot-metrics.get, ops.sessions-live.get, ops.status.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.app-state.get, platform.health.get, platform.ready.get, platform.service-notices.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.presence.get, profile.presence.put, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation-kinds.put, student.accommodation.get, student.accommodation.put, student.addin-link.delete, student.addin-link.get, student.addin-link.post, student.addin-record.get, student.assessment-publication.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-announcements.get, student.course-literature.get, student.course-weekly-plan.get, student.course.get, student.data-export.get, student.deadline-history.get, student.deadline-request.delete, student.deadline-request.post, student.deadline-requests.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.evidence-export.get, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-sources.check.post, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.network-tool-runs.post, support.network-tools.get, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assessment-publication.post, teacher.assessment-publications.post, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-status-export.get, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.comments-publish.post, teacher.course-announcements.get, teacher.course-announcements.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-passing-rules.get, teacher.course-passing-rules.put, teacher.course-status-export.get, teacher.course-students.get, teacher.course-week-materials.delete, teacher.course-week-materials.post, teacher.course-week.put, teacher.course-weekly-plan.get, teacher.courses.get, teacher.deadline-calendar.get, teacher.deadline-extension-some.post, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.deadline-request-decision.post, teacher.deadline-requests.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.returns-for-revision.post, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.event-explanations.get, work.event-explanations.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-question-suggestions.post, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestone-versions.compare.get, work.milestone-versions.confirm.post, work.milestone-versions.file-facts.get, work.milestone-versions.get, work.milestone-versions.post, work.milestone-versions.share.post, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server a9e592f7 (API 1.281.0).
// Faza 3: addin.pair.post, addin.records.post, analysis.catalogue.get, analysis.runs.post, auth.backchannel-logout.post, auth.callback.get, auth.login.get, auth.logout-all.post, auth.logout.post, auth.webauthn-assertion.post, auth.webauthn-challenge.post, auth.webauthn-registration.post, client.context.post, client.error.post, cloud-imports.callback.get, cloud-imports.disconnect.post, cloud-imports.providers.get, collaboration.comment-confirmation.post, collaboration.comment-place.post, collaboration.comments.post, collaboration.revision-requests.post, collaboration.revision-send.post, collaboration.suggestion-accept.post, collaboration.suggestion-reject.post, collaboration.suggestions-list.post, collaboration.suggestions.post, course.aggregate.get, course.weekly-plan-material.get, csp.report-uri.post, csp.reports.post, downloads.manifest.get, evidence.commit-four.post, evidence.commit.post, evidence.log-consistency.get, evidence.log-inclusion.get, evidence.log-keys.get, evidence.open.post, evidence.replay.post, infrastructure.metrics.get, infrastructure.permission.get, institution.academic-years.get, institution.acknowledgment.post, institution.action-log.get, institution.admin-actions.get, institution.admin-actions.page.get, institution.admin-course-opening-resolution.post, institution.admin-course-openings.get, institution.admin-courses.get, institution.admin-courses.post, institution.assignment-late-submission.put, institution.assignment-team-setting.get, institution.assignment-team-setting.put, institution.assignment-versions.post, institution.assignment.get, institution.assistant-request-limit.get, institution.assistant-request-limit.put, institution.assistant-setting.get, institution.branding-logo.get, institution.branding.get, institution.branding.put, institution.config-versions.post, institution.config.get, institution.course-assignments.post, institution.course-group-teachers.post, institution.course-groups.get, institution.course-groups.post, institution.courses.post, institution.enrollment-code-revocation.post, institution.enrollment-code-state.get, institution.enrollment-code.post, institution.enrollments.post, institution.faculty-exam-term-proposals.confirm.post, institution.faculty-exam-term-proposals.get, institution.faculty-exam-term-proposals.post, institution.faculty-exam-term-proposals.reject.post, institution.faculty-exam-terms.delete, institution.faculty-exam-terms.get, institution.faculty-exam-terms.post, institution.faculty-exam-terms.second.get, institution.faculty-exam-terms.second.post, institution.faculty-exam-terms.second.student.get, institution.faculty-rules.get, institution.faculty-rules.post, institution.faculty-rules.student.get, institution.isvu-courses.get, institution.isvu-roster-imports.post, institution.legal-hold-release.post, institution.legal-holds.get, institution.legal-holds.post, institution.milestone-template.get, institution.milestone-template.put, institution.origin-threshold.delete, institution.origin-threshold.put, institution.origin-thresholds.get, institution.retention.get, institution.role-confirmation.post, institution.role-revocation.post, institution.roster-import-confirm.post, institution.roster-imports.post, institution.sessions-live.get, institution.student-data-export-students.get, institution.student-data-exports-approve.post, institution.student-data-exports.get, institution.student-data-exports.post, institution.student-removal.post, institution.student-return.post, institution.student-work-language.post, institution.teacher-roles.get, institution.teaching-group-members.put, institution.teaching-team-candidates.get, institution.teaching-team-view.get, institution.teaching-team.get, institution.teaching-team.post, institution.thesis-forms.get, institution.thesis-forms.post, institution.thesis-overview.get, institution.thesis-settings.get, institution.thesis-settings.put, institution.work-language.post, institution.work-template.get, institution.work-template.put, institution.work-work-language.get, institution.work-work-language.post, live.document.get, live.document.put, me.pins.get, me.pins.put, me.profile-photo-image.get, me.profile-photo.delete, me.profile-photo.get, me.profile-photo.put, mentorship.key-dates.get, mentorship.notes.get, mentorship.notes.post, mentorship.open.post, mentorship.overview.get, mentorship.request-approve.post, mentorship.request-decline.post, mentorship.request-withdraw.post, mentorship.requests.post, mentorship.student-mentor-candidates.get, mentorship.student-mentorships.get, mentorship.student-requests.get, mentorship.working-style.get, mentorship.working-style.put, notifications.archive.post, notifications.course-announcements.list.get, notifications.list.get, notifications.mentorship-opened.list.get, notifications.messages-and-slots.list.get, notifications.muted-kinds-all.get, notifications.muted-kinds-all.put, notifications.muted-kinds.get, notifications.muted-kinds.put, notifications.questionnaires.list.get, notifications.read.post, notifications.restore.post, notifications.returned-for-revision.list.get, notifications.snooze.post, notifications.work-events.list.get, ops.action-log.get, ops.alarm-acknowledgments.post, ops.alarms.get, ops.app-state.get, ops.app-state.put, ops.events.get, ops.incident-updates.post, ops.incidents.get, ops.incidents.post, ops.infrastructure-permissions.get, ops.infrastructure-permissions.post, ops.infrastructure-revocations.post, ops.pilot-metrics.get, ops.sessions-live.get, ops.status.get, peer-review.allocate.post, peer-review.review-withdrawal.post, peer-review.round.get, peer-review.round.put, peer-review.teacher-overview.get, platform.app-state.get, platform.health.get, platform.ready.get, platform.service-notices.get, platform.status.get, practice.entries.get, practice.entries.post, practice.placements.get, practice.placements.post, practice.signoffs.get, practice.signoffs.post, profile.interface-locale.get, profile.interface-locale.post, profile.isvu-sync.get, profile.me.get, profile.presence.get, profile.presence.put, profile.self-note-key-checked.delete, profile.self-note-key.delete, profile.self-note-key.get, profile.self-note-key.put, profile.staff-affiliation.get, profile.upcoming-deadlines.get, projection.process-summary-details.post, projection.process-summary.post, public.verification-code.post, public.verification.post, settings.catalogue.get, settings.values.get, settings.values.put, sources.lookup.post, sources.search.post, student-work.start.post, student-work.works.get, student.access-log.get, student.accommodation-kinds.put, student.accommodation.get, student.accommodation.put, student.action-log.get, student.addin-link.delete, student.addin-link.get, student.addin-link.post, student.addin-record.get, student.assessment-publication.get, student.assignment-assistant-requests.get, student.assignment-assistant.get, student.assignment-code-tests.get, student.assignment-format-rules.get, student.assignment-late-submission.get, student.assignment-profile-tools.get, student.assignment-progress.get, student.assignment-requirements.get, student.assignment-rubric.get, student.assignment-submission-reconstruction.get, student.assignment-submissions.get, student.assignment-template.get, student.assignment-work.get, student.assignments.get, student.assistant-conversation.get, student.assistant-conversations.get, student.assistant-request.post, student.course-announcements.get, student.course-literature.get, student.course-weekly-plan.get, student.course.get, student.data-export.get, student.deadline-history.get, student.deadline-request.delete, student.deadline-request.post, student.deadline-requests.get, student.declaration-attachments.post, student.declaration-conversations.get, student.declaration-second.get, student.declaration-second.put, student.declaration-third.get, student.declaration-third.put, student.declaration.get, student.declaration.put, student.enrollments.get, student.enrollments.post, student.evidence-export.get, student.exercise-rubric-publication.get, student.late-exceptions.get, student.mentored-assignments.get, student.my-assignments.get, student.notice-read.post, student.notice.get, student.peer-review-tasks.get, student.peer-review-work.get, student.peer-review.post, student.peer-reviews-received.get, student.portable-record.get, student.practice-feedback.post, student.qual-code.delete, student.qual-code.patch, student.qual-codes.get, student.qual-codes.post, student.qual-export.get, student.qual-material.delete, student.qual-material.get, student.qual-materials.get, student.qual-materials.post, student.qual-segment.delete, student.qual-segments.get, student.qual-segments.post, student.questionnaire-responses.post, student.questionnaire.get, student.questionnaires.get, student.receipt-pdf.get, student.source-proof-image.get, student.source-proof-requests.get, student.source-proof.delete, student.source-proofs.get, student.source-proofs.post, student.submission-confirmation-code.get, student.submission-history.get, student.submission-notes.get, student.submission-notes.post, student.submission-package-link.post, student.submission-package.get, student.submission-withdrawal.get, student.submission-withdrawal.post, student.submission.get, student.text-check-config.get, student.work-grade.get, student.work-sources.check.post, student.work-sources.delete, student.work-sources.put, student.work-sources.get, student.work-team-contribution.get, student.work-team.get, student.work-team.post, student.working-criteria.get, submission.submit-second.post, submission.submit.post, support.network-tool-runs.post, support.network-tools.get, support.problem-report-status.post, support.problem-report.post, support.problem-reports.get, support.problem-reports.post, teacher.access.get, teacher.assessment-publication.post, teacher.assessment-publications.post, teacher.assignment-code-tests.get, teacher.assignment-code-tests.put, teacher.assignment-copy.post, teacher.assignment-follow-up.get, teacher.assignment-grade.get, teacher.assignment-late-submission.get, teacher.assignment-milestones.get, teacher.assignment-milestones.put, teacher.assignment-overview.get, teacher.assignment-profile-tools.get, teacher.assignment-profile-tools.put, teacher.assignment-rubric.get, teacher.assignment-rubric.put, teacher.assignment-status-export.get, teacher.assignment-submissions.post, teacher.assignment-template.put, teacher.comment-bank-entry.put, teacher.comment-bank.delete, teacher.comment-bank.get, teacher.comment-bank.post, teacher.comments-publish.post, teacher.course-action-log.get, teacher.course-announcements.get, teacher.course-announcements.post, teacher.course-assignments-copy.post, teacher.course-assistant.get, teacher.course-assistant.put, teacher.course-input-rhythm.get, teacher.course-input-rhythm.put, teacher.course-literature.delete, teacher.course-literature.put, teacher.course-literature.get, teacher.course-openings.post, teacher.course-passing-rules.get, teacher.course-passing-rules.put, teacher.course-status-export.get, teacher.course-students.get, teacher.course-week-materials.delete, teacher.course-week-materials.post, teacher.course-week.put, teacher.course-weekly-plan.get, teacher.courses.get, teacher.deadline-calendar.get, teacher.deadline-extension-some.post, teacher.deadline-extension.post, teacher.deadline-extensions.get, teacher.deadline-request-decision.post, teacher.deadline-requests.get, teacher.declaration-conversation.get, teacher.declaration-question.get, teacher.declaration-question.put, teacher.declaration-required.get, teacher.declaration-required.put, teacher.declaration-second.get, teacher.declaration-third.get, teacher.declaration.get, teacher.exercise-rubric-definition.get, teacher.exercise-rubric-publication.put, teacher.fast-path.post, teacher.input-rhythm.delete, teacher.input-rhythm.get, teacher.input-rhythm.put, teacher.late-exception.post, teacher.late-exceptions.get, teacher.literature-seen.put, teacher.mentorship-request-decision.post, teacher.mentorship-requests.get, teacher.mentorship.get, teacher.mentorships.get, teacher.merlin-package-download.get, teacher.merlin-package.get, teacher.merlin-packages.post, teacher.merlin-roster-csv.get, teacher.merlin-roster.get, teacher.note.delete, teacher.practice-feedback.get, teacher.practice-feedback.put, teacher.questionnaire-export.get, teacher.questionnaire-manual-responses.post, teacher.questionnaire-state.post, teacher.questionnaire.get, teacher.questionnaire.patch, teacher.questionnaires.get, teacher.questionnaires.post, teacher.receipt-pdf.get, teacher.returns-for-revision.post, teacher.source-guidance.get, teacher.source-proof-image.get, teacher.source-proof-request.delete, teacher.source-proof-request.put, teacher.source-proofs.get, teacher.source-recommendation.delete, teacher.source-recommendation.put, teacher.student-accommodation.get, teacher.submission-confirmation-code.get, teacher.submission-detail.get, teacher.submission-history.get, teacher.submission-notes.get, teacher.submission-receipt.get, teacher.submission-withdrawal.get, teacher.submission-withdrawal.post, teacher.submissions-bulk-link.post, teacher.submissions-bulk.get, teacher.submissions.get, teacher.work-grade.get, teacher.work-grade.put, teacher.work-rubric-mark.put, teacher.work-rubric.get, teacher.work-team-contribution.get, teacher.work-team-member.post, teacher.work-teams.get, teacher.work-teams.post, teacher.work.get, teacher.work.submitted-version.get, teacher.working-criteria.get, teacher.working-criterion.put, work.access.get, work.ai-transfer.post, work.assistant-match-explanation.post, work.assistant-match.get, work.assistant-match.post, work.attachments.get, work.attachments.post, work.autotyper-flag.get, work.changes-since-review-structured.get, work.changes-since-review.get, work.checkpoints.post, work.cloud-imports.connect.post, work.cloud-imports.versions.get, work.cloud-imports.versions.post, work.comment-draft.delete, work.comment-drafts-second.post, work.comment-drafts.get, work.comment-drafts.post, work.comments.publish-selected.post, work.comments.publish.post, work.compare.get, work.consultation-additions.post, work.consultation-confirmation.post, work.consultation-records.get, work.consultation-records.post, work.consultation-slot-close.post, work.consultation-slot-details.get, work.consultation-slot-requests.post, work.consultation-slots.get, work.consultation-slots.post, work.consultation-slots.patch, work.consultation-task-mark.post, work.consultation-tasks.get, work.consultation-tasks.post, work.direct-edit.get, work.direct-edit.put, work.event-disputes.get, work.event-disputes.post, work.event-explanations.get, work.event-explanations.post, work.export-pdf.get, work.export-sheet-csv.get, work.export-sheet-xlsx.get, work.export-slides.get, work.export.get, work.imports.confirm.post, work.imports.get, work.imports.post, work.imports.preview.post, work.input-rhythm-setting.get, work.input-rhythm.delete, work.input-rhythm.get, work.input-rhythm.post, work.interview-appointment.put, work.interview-explanations.post, work.interview-held.post, work.interview-invite.post, work.interview-notes.post, work.interview-pdf.get, work.interview-question-suggestions.post, work.interview-questions.delete, work.interview-questions.post, work.interview.get, work.mentor-consent.get, work.mentor-consent.put, work.messages.get, work.messages.post, work.milestone-plan.add.post, work.milestone-plan.apply-template.post, work.milestone-plan.get, work.milestone-states.get, work.milestone-versions.compare.get, work.milestone-versions.confirm.post, work.milestone-versions.file-facts.get, work.milestone-versions.get, work.milestone-versions.post, work.milestone-versions.share.post, work.milestones.approve.post, work.milestones.delete, work.milestones.patch, work.milestones.details.patch, work.milestones.get, work.milestones.request-revision.post, work.milestones.submit.post, work.origin-composition.get, work.origin-segments.get, work.origin-segments.post, work.origin-thresholds.get, work.plan.get, work.plan.put, work.plan.state.get, work.plan.state.put, work.reading-place.delete, work.reading-place.put, work.restore.post, work.return-for-revision.post, work.review.post, work.revision-due.get, work.sealed-self-note.delete, work.sealed-self-note.get, work.sealed-self-note.put, work.seen-by-student.get, work.seen.post, work.self-note.delete, work.self-note.get, work.self-note.put, work.source-notes.delete, work.source-notes.get, work.source-notes.patch, work.source-notes.post, work.submitted-round.get, work.teacher-notes.get, work.teacher-notes.post, work.thesis-committee.get, work.thesis-committee.put, work.thesis-form.put, work.thesis-forms.get, work.thesis-stage.get, work.thesis-stage.put, work.thesis-topic-decision.post, work.thesis-topic.get, work.thesis-topic.put, work.version.get, work.versions.get from Institution_server 40a27201 (API 1.283.0).
export type MigrationOperations = {
  "institution.admin-courses.post": {
    params: undefined;
    query: undefined;
    body: { "name": string; "academicYear": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "holderId": string; "groups": (string)[] };
    success: { status: 200; body: { "id": string; "groups": ({ "id": string; "name": string })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable" | "conflict";
  };
  "institution.course-assignments.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "requestKey": string; "title": string; "instructions": string; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "opensAt": string; "dueAt": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "importAllowed": boolean; "wordMin": number | null; "wordMax": number | null; "aiPurposeReasons"?: { "formatting"?: string; "proofreading"?: string; "literature_search"?: string; "transcription"?: string; "translation"?: string }; "groupIds"?: (string)[]; "externalToolsAllowed"?: boolean; "aiSummaryOnly"?: boolean; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet"; "isPractice"?: boolean };
    success: { status: 201; body: { "id": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable" | "conflict";
  };
  "institution.course-group-teachers.post": {
    params: { "groupId": string };
    query: undefined;
    body: { "teacherId": string };
    success: { status: 200; body: { "assigned": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "institution.course-groups.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "groups": ({ "id": string; "name": string; "teachers": ({ "id": string; "givenName": string; "familyName": string })[]; "students": number })[] }; headers: {  } };
    errorCode: "unauthorized" | "invalid_input" | "forbidden" | "unavailable";
  };
  "institution.course-groups.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "name": string };
    success: { status: 200; body: { "id": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "profile.me.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "institution": { "slug": string; "displayName": string | null }; "roles": ("student" | "teacher" | "network_engineer" | "institution_admin")[]; "displayName": string | null; "journalScope": string; "sessionTag": string }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "public.verification.post": {
    params: undefined;
    query: undefined;
    body: { "submissionId": string; "artifactSha256": string };
    success: { status: 200; body: { "match": true; "submittedAt": string; "signedAt": string; "keyId": string } | { "match": false }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "student.assignments.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "courses": ({ "id": string; "name": string; "academicYear"?: string; "groups"?: ({ "id": string; "name": string })[]; "teachers"?: ({ "id": string; "givenName": string; "familyName": string; "role": "holder" | "collaborator" })[]; "assignments": ({ "id": string; "title": string; "dueAt": string; "noticeFirst": boolean; "workType"?: "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "mentor"?: { "id": string; "givenName": string; "familyName": string } | null; "extendedDueAt"?: string | null; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet"; "isPractice"?: boolean })[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "student.enrollments.post": {
    params: undefined;
    query: undefined;
    body: { "code": string };
    success: { status: 200; body: { "outcome": "enrolled" | "already_enrolled" | "enrolled_no_assignment"; "courseId": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "invalid_code" | "expired_code" | "too_many_attempts" | "forbidden" | "unavailable";
  };
  "student.notice-read.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "versionNo": number };
    success: { status: 200; body: { "readAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_assignment_id" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.assignment-overview.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "students": ({ "studentId": string; "givenName": string; "familyName": string; "groupName": string | null; "submitted": false; "requestedMinute": null; "afterDeadline": null; "evidenceRecord": null } | { "studentId": string; "givenName": string; "familyName": string; "groupName": string | null; "submitted": true; "requestedMinute": string; "afterDeadline": boolean; "evidenceRecord": "continuous" | "with_gaps" | null } | { "studentId": string; "givenName": null; "familyName": null; "groupName": string | null; "submitted": false; "requestedMinute": null; "afterDeadline": null; "evidenceRecord": null } | { "studentId": string; "givenName": null; "familyName": null; "groupName": string | null; "submitted": true; "requestedMinute": string; "afterDeadline": boolean; "evidenceRecord": "continuous" | "with_gaps" | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.deadline-extension.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "scope": "one"; "studentId": string; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" } | { "scope": "all"; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" | "all" };
    success: { status: 201; body: { "extension": { "id": string; "scope": "one" | "all"; "studentId": string | null; "previousDueAt": string; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" | "all" | null; "createdBy": string; "createdAt": string }; "existingSubmissionsUnchanged": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.deadline-extensions.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "extensions": ({ "id": string; "scope": "one" | "all"; "studentId": string | null; "previousDueAt": string; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" | "all" | null; "createdBy": string; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.consultation-additions.post": {
    params: { "documentId": string; "recordId": string };
    query: undefined;
    body: { "text": string };
    success: { status: 201; body: { "id": string; "text": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.consultation-records.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "records": ({ "id": string; "heldOn": string; "revision": number; "topic": string; "agreement": string; "additions": ({ "id": string; "text": string; "createdAt": string })[]; "heldAt"?: string | null; "confirmation"?: { "state": "confirmed" | "objected"; "objection": string | null; "answeredAt": string } | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.consultation-records.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "heldOn": string; "revision": number; "topic": string; "agreement": string; "heldAt"?: string | null };
    success: { status: 201; body: { "id": string; "heldOn": string; "revision": number; "topic": string; "agreement": string; "additions": ({ "id": string; "text": string; "createdAt": string })[]; "heldAt"?: string | null; "confirmation"?: { "state": "confirmed" | "objected"; "objection": string | null; "answeredAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.versions.get": {
    params: { "documentId": string };
    query: { "beforeRevision"?: string };
    body: undefined;
    success: { status: 200; body: { "versions": ({ "kind": "submission"; "revision": number; "savedMinute": string; "afterDeadline": boolean } | { "kind": "checkpoint"; "revision": number; "savedMinute": string; "restoredFromRevision"?: number; "name"?: string })[]; "nextBeforeRevision": number | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "student.notice.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignmentId": string; "versionNo": number; "templateVersion": number; "title": string; "instructions": string; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "opensAt": string; "dueAt": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "wordMin": number | null; "wordMax": number | null; "aiPurposeReasons"?: { "formatting"?: string; "proofreading"?: string; "literature_search"?: string; "transcription"?: string; "translation"?: string }; "readAt": string | null; "acknowledgedAt": string | null; "purposeCatalogVersion"?: number; "aiSummaryOnly"?: boolean; "previousVersion"?: { "versionNo": number; "title": string; "instructions": string; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "opensAt": string; "dueAt": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "wordMin": number | null; "wordMax": number | null; "aiPurposeReasons"?: { "formatting"?: string; "proofreading"?: string; "literature_search"?: string; "transcription"?: string; "translation"?: string } } | null; "courseName"?: string | null; "mentorName"?: string | null; "differsFromFacultyRules"?: boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.milestones.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "milestones": ({ "id": string; "title": string; "description": string; "dueAt": string | null; "state": "open" | "submitted" | "approved" | "returned" })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.milestones.patch": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: { "dueAt": string };
    success: { status: 200; body: { "id": string; "title": string; "description": string; "dueAt": string | null; "state": "open" | "submitted" | "approved" | "returned" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.messages.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "messages": ({ "id": string; "senderRole": "student" | "teacher"; "text": string; "createdAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.messages.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "text": string };
    success: { status: 201; body: { "id": string; "senderRole": "student" | "teacher"; "text": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.submission-receipt.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" } | { "state": "ceka"; "revision": number; "requestedAt": string } | { "state": "potvrdeno"; "receipt": { "payload": { "receiptSchema": "ductus-submission-receipt-v2"; "submissionId": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "evidencePackageId": string; "revision": number; "artifactSha256": string; "evidenceHeadSegmentHash": string; "evidenceRecord": "continuous" | "with_gaps"; "requestedAt": string; "dueAt": string; "afterDeadline": boolean; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable" | "not_found";
  };
  "teacher.work.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "documentId": string; "studentId": string; "studentName": string | null; "assignmentId": string; "state": "predano" | "nije_predano" | "nakon_roka" | "ceka"; "prevDocumentId": string | null; "nextDocumentId": string | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "institution.assignment.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignmentId": string; "courseId": string; "versionNo": number; "title": string; "instructions": string; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "opensAt": string; "dueAt": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "importAllowed": boolean; "wordMin": number | null; "wordMax": number | null; "aiPurposeReasons"?: { "formatting"?: string; "proofreading"?: string; "literature_search"?: string; "transcription"?: string; "translation"?: string }; "groupIds"?: (string)[]; "externalToolsAllowed"?: boolean; "aiSummaryOnly"?: boolean; "isPractice"?: boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "not_found" | "unavailable";
  };
  "institution.work-work-language.get": {
    params: { "assignmentId": string; "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "title": string; "assignmentLanguage": "hr" | "en"; "exception": "hr" | "en" | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "teacher.merlin-roster.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "rows": ({ "familyName": string; "givenName": string; "submitted": false; "submittedMinute": null; "afterDeadline": null; "pdfName": null; "pdfSha256": null; "docxName": null; "docxSha256": null } | { "familyName": string; "givenName": string; "submitted": true; "submittedMinute": string; "afterDeadline": boolean; "pdfName": string; "pdfSha256": string; "docxName": string; "docxSha256": string } | { "familyName": null; "givenName": null; "submitted": false; "submittedMinute": null; "afterDeadline": null; "pdfName": null; "pdfSha256": null; "docxName": null; "docxSha256": null } | { "familyName": null; "givenName": null; "submitted": true; "submittedMinute": string; "afterDeadline": boolean; "pdfName": string; "pdfSha256": string; "docxName": string; "docxSha256": string })[]; "extensionReasons": ({ "studentId": string | null; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" | "all" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.merlin-roster-csv.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.merlin-packages.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "requestKey": string };
    success: { status: 202; body: { "id": string; "state": "queued" | "ready" | "failed" | "expired" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.merlin-package.get": {
    params: { "assignmentId": string; "packageId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "id": string; "state": "queued" | "failed" } | { "id": string; "state": "ready"; "downloadPath": string; "expiresAt": string; "sha256": string } | { "id": string; "state": "expired"; "expiresAt": string; "sha256": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.merlin-package-download.get": {
    params: { "assignmentId": string; "packageId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string; "x-content-sha256"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "conflict" | "not_allowed";
  };
  "student.text-check-config.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabledCheckIds": (string)[]; "lektaProfileId": string | null; "citationStyle"?: "fpzg" | "apa" | "chicago" | "ieee" | "vancouver" | "fusnote" }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.assignment-requirements.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "wordRange": { "min": number; "max": number | null } | { "min": null; "max": number } | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "institution.teaching-group-members.put": {
    params: { "id": string; "groupId": string };
    query: undefined;
    body: { "assistantIds": (string)[]; "studentIds": (string)[] };
    success: { status: 200; body: { "updated": true }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "conflict";
  };
  "institution.teaching-team.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "holderId": string | null; "assistantIds": (string)[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.teaching-team.post": {
    params: { "id": string };
    query: undefined;
    body: { "assistantIds": (string)[] };
    success: { status: 200; body: { "updated": true }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type";
  };
  "institution.teaching-team-view.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "role": "holder"; "holderId": string; "assistants": ({ "id": string; "name": string })[]; "students": ({ "id": string; "name": string; "groupId": string | null })[]; "groups": ({ "id": string; "name": string; "assistantIds": (string)[] })[] } | { "role": "assistant"; "groups": ({ "id": string; "name": string; "students": ({ "id": string; "name": string })[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "work.source-notes.get": {
    params: { "id": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "notes": ({ "id": string; "quote": string | null; "page": string | null; "note": string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "ops.pilot-metrics.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "asOf": string; "minimumGroup": 5; "submissions": { "recorded": 0 | number | null; "notRecorded": 0 | number | null }; "receipts": { "issued": 0 | number | null; "pending": 0 | number | null }; "helpRequests": { "total": 0 | number | null; "saveProblems": 0 | number | null }; "receiptTime": { "p50Ms": number | null; "p95Ms": number | null } }; headers: {  } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.faculty-rules.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "rules": ({ "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "versions": ({ "versionNo": number; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "importAllowed": boolean; "origin": "operator" | "administrator"; "publishedAt": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.faculty-rules.post": {
    params: undefined;
    query: undefined;
    body: { "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "basedOnVersionNo": number | null; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "importAllowed": boolean };
    success: { status: 201; body: { "versionNo": number; "publishedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "invalid_work_type" | "invalid_ai_policy" | "invalid_ai_purposes" | "invalid_evidence_profile" | "conflict" | "unavailable";
  };
  "teacher.assignment-copy.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "requestKey": string; "courseId": string; "opensAt"?: string; "dueAt"?: string };
    success: { status: 201; body: { "id": string; "versionNo": 1 }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "institution.retention.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "classes": ({ "key": "sessions" | "live-state" | "versions" | "change-times" | "access-log" | "receipts"; "label": string; "retentionDays": number | null; "mode": "execute" | "dry-run"; "candidates": number | null; "lastRunAt": string | null; "periodStatus"?: "decided" | "awaiting_decision" | "never_deleted"; "periodStatusKey"?: "adminSettings.retentionPeriod.decided" | "adminSettings.retentionPeriod.awaitingDecision" | "adminSettings.retentionPeriod.neverDeleted" })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.legal-holds.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "holds": ({ "holdId": string; "subjectType": "work" | "student" | "assignment"; "subjectId": string; "caseReference": string; "placedBy": string; "placedAt": string; "releasedBy": string | null; "releasedAt": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "institution.legal-holds.post": {
    params: undefined;
    query: undefined;
    body: { "subjectType": "work" | "student" | "assignment"; "subjectId": string; "caseReference": string };
    success: { status: 201; body: { "holdId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "unavailable";
  };
  "institution.legal-hold-release.post": {
    params: { "holdId": string };
    query: undefined;
    body: { "reason": string };
    success: { status: 200; body: { "holdId": string; "releasedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "institution.student-data-exports.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "exports": ({ "exportId": string; "state": "requested" | "approved" | "ready" | "downloaded" | "expired"; "requestedAt": string; "expiresAt": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "institution.student-data-exports.post": {
    params: undefined;
    query: undefined;
    body: { "studentId": string; "identityCheckedBy": "identity_card" | "passport" | "student_card"; "note": string };
    success: { status: 201; body: { "exportId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "institution.student-data-exports-approve.post": {
    params: { "exportId": string };
    query: undefined;
    body: { "reference": string };
    success: { status: 200; body: { "exportId": string; "state": "approved" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "student.data-export.get": {
    params: { "token": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string; "x-content-sha256"?: string } };
    errorCode: "not_allowed" | "unavailable";
  };
  "work.consultation-slots.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "slots": ({ "id": string; "startsAt": string; "proposedAt": string; "state": "requested" | "countered" | "confirmed"; "topic"?: string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.consultation-slots.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "startsAt": string; "topic"?: string };
    success: { status: 201; body: { "id": string; "startsAt": string; "proposedAt": string; "state": "requested" | "countered" | "confirmed"; "topic"?: string | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input";
  };
  "work.consultation-slots.patch": {
    params: { "documentId": string; "slotId": string };
    query: undefined;
    body: { "action": "confirm" } | { "action": "counter"; "startsAt": string } | { "action": "accept" };
    success: { status: 200; body: { "id": string; "startsAt": string; "proposedAt": string; "state": "requested" | "countered" | "confirmed"; "topic"?: string | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input" | "conflict";
  };
  "mentorship.student-mentor-candidates.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "candidates": ({ "teacherId": string; "name": { "givenName": string; "familyName": string } | null; "department": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "mentorship.student-requests.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "requests": ({ "requestId": string; "teacherId": string; "teacherName": { "givenName": string; "familyName": string } | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "requestedAt": string; "state": "requested"; "endedAt": null; "mentorshipId": null; "declineReason"?: null } | { "requestId": string; "teacherId": string; "teacherName": { "givenName": string; "familyName": string } | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "requestedAt": string; "state": "approved"; "endedAt": string; "mentorshipId": string; "declineReason"?: null } | { "requestId": string; "teacherId": string; "teacherName": { "givenName": string; "familyName": string } | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "requestedAt": string; "state": "declined"; "endedAt": string; "mentorshipId": null; "declineReason"?: string | null } | { "requestId": string; "teacherId": string; "teacherName": { "givenName": string; "familyName": string } | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "requestedAt": string; "state": "withdrawn"; "endedAt": string; "mentorshipId": null; "declineReason"?: null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "mentorship.requests.post": {
    params: undefined;
    query: undefined;
    body: { "teacherId": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis" };
    success: { status: 201; body: { "requestId": string; "state": "requested" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "mentorship.request-withdraw.post": {
    params: { "requestId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "requestId": string; "state": "withdrawn" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.submissions-bulk-link.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "format": "pdf" | "docx" };
    success: { status: 201; body: { "format": "pdf" | "docx"; "downloadPath": string; "expiresAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.submissions-bulk.get": {
    params: { "assignmentId": string; "format": "pdf" | "docx" };
    query: { "token": string };
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string; "x-content-sha256"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "not_allowed" | "unavailable";
  };
  "student.submission-package-link.post": {
    params: { "submissionId": string };
    query: undefined;
    body: { "kind": "package" | "referada" };
    success: { status: 201; body: { "kind": "package" | "referada"; "downloadPath": string; "expiresAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "student.submission-package.get": {
    params: { "submissionId": string; "kind": "package" | "referada" };
    query: { "token": string };
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string; "x-content-sha256"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "not_allowed" | "unavailable";
  };
  "work.export-pdf.get": {
    params: { "assignmentId": string; "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "filename": "rad.pdf"; "pdfBase64": string; "outputSha256": string; "format": "pdf"; "reportHash": null; "docxBase64": string; "noticeKey": "workExport.plainPdf" } | { "filename": "rad.pdf"; "pdfBase64": string; "outputSha256": string; "format": "pdfa-2u"; "reportHash": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.submission-withdrawal.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "withdrawable": boolean; "receipts": ({ "withdrawalId": string; "assignmentId": string; "revision": number; "withdrawnAt": string; "signature": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.submission-withdrawal.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "status": "withdrawn"; "receipt": { "payload": { "receiptSchema": "ductus-submission-withdrawal-receipt-v1"; "withdrawalId": string; "submissionId": string; "submissionReceiptSha256": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "withdrawnAt": string; "dueAt": string; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "not_allowed" | "refused" | "not_started" | "conflict" | "unavailable";
  };
  "teacher.submission-withdrawal.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "allowed": boolean; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.submission-withdrawal.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "allowed": boolean };
    success: { status: 200; body: { "allowed": boolean; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.compare.get": {
    params: { "documentId": string };
    query: { "from": string; "to": string };
    body: undefined;
    success: { status: 200; body: { "from": number; "to": number; "blocks": ({ "kind": "paragraph" | "bulletItem" | "quote"; "change": "unchanged" | "removed" | "added"; "text": string } | { "kind": "heading"; "level": number; "change": "unchanged" | "removed" | "added"; "text": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "platform.status.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "checkedAt": string; "components": { "writing": "radi" | "ne_radi" | "nije_ukljuceno"; "submission": "radi" | "ne_radi" | "nije_ukljuceno"; "mentorView": "radi" | "ne_radi" | "nije_ukljuceno" }; "maintenanceWindows"?: ({ "startsAt": string; "endsAt": string })[] }; headers: {  } };
    errorCode: "unavailable";
  };
  "teacher.mentorship-requests.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "requests": ({ "requestId": string; "student": { "givenName": string; "familyName": string } | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "requestedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.mentorship-request-decision.post": {
    params: undefined;
    query: undefined;
    body: { "requestId": string; "decision": "approve" } | { "requestId": string; "decision": "decline"; "reason"?: string };
    success: { status: 200; body: { "decision": "approve"; "mentorshipId": string } | { "decision": "decline" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "teacher.working-criteria.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "criteria": ({ "id": "topic" | "structure" | "sources" | "method" | "language" | "formatting"; "label": string; "assessment": 0 | 1 | 2 | null; "note": string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.working-criterion.put": {
    params: { "documentId": string; "criterionId": string };
    query: undefined;
    body: { "assessment": 0 | 1 | 2 | null; "note": string | null };
    success: { status: 200; body: { "id": "topic" | "structure" | "sources" | "method" | "language" | "formatting"; "label": string; "assessment": 0 | 1 | 2 | null; "note": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.submission-history.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "events": ({ "kind": "submission"; "id": string; "attempt": number; "submissionId": string; "revision": number; "at": string; "afterDeadline": boolean; "receipt": { "payload": { "receiptSchema": "ductus-submission-receipt-v2"; "submissionId": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "evidencePackageId": string; "revision": number; "artifactSha256": string; "evidenceHeadSegmentHash": string; "evidenceRecord": "continuous" | "with_gaps"; "requestedAt": string; "dueAt": string; "afterDeadline": boolean; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } | null } | { "kind": "withdrawal"; "id": string; "attempt": number; "submissionId": string; "revision": number; "at": string; "receipt": { "payload": { "receiptSchema": "ductus-submission-withdrawal-receipt-v1"; "withdrawalId": string; "submissionId": string; "submissionReceiptSha256": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "withdrawnAt": string; "dueAt": string; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "auth.backchannel-logout.post": {
    params: undefined;
    query: undefined;
    body: { "logout_token": string; [key: string]: unknown };
    success: { status: 200; body: undefined; headers: {  } };
    errorCode: "invalid_logout_token" | "unavailable";
  };
  "auth.callback.get": {
    params: undefined;
    query: { "code"?: string; "state"?: string; [key: string]: unknown };
    body: undefined;
    success: { status: 303; body: undefined; headers: { "location"?: string; "set-cookie"?: string[] } };
    errorCode: "login_failed" | "login_refused" | "unavailable";
  };
  "auth.login.get": {
    params: undefined;
    query: { "returnTo"?: string; [key: string]: unknown };
    body: undefined;
    success: { status: 303; body: undefined; headers: { "location"?: string; "set-cookie"?: string[] } };
    errorCode: "unavailable";
  };
  "auth.logout-all.post": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 303; body: undefined; headers: { "location"?: string; "set-cookie"?: string[] } };
    errorCode: "forbidden" | "unavailable";
  };
  "auth.logout.post": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 303; body: undefined; headers: { "location"?: string; "set-cookie"?: string[] } };
    errorCode: "forbidden" | "unavailable";
  };
  "auth.webauthn-assertion.post": {
    params: undefined;
    query: undefined;
    body: { "authenticatorData": string; "clientDataJSON": string; "credentialId": string; "signature": string };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable" | "challenge_invalid" | "ceremony_invalid" | "forbidden" | "counter_not_increased";
  };
  "auth.webauthn-challenge.post": {
    params: undefined;
    query: undefined;
    body: { "purpose": "registration" | "assertion" };
    success: { status: 200; body: { "challenge": string; "rpId": string; "timeoutMs": number; "purpose": "registration"; "userHandle": string } | { "challenge": string; "rpId": string; "timeoutMs": number; "purpose": "assertion"; "allowCredentials": (string)[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "auth.webauthn-registration.post": {
    params: undefined;
    query: undefined;
    body: { "authenticatorData": string; "clientDataJSON": string; "credentialId": string };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable" | "challenge_invalid" | "ceremony_invalid" | "forbidden" | "conflict";
  };
  "client.context.post": {
    params: undefined;
    query: undefined;
    body: { "app": "web" | "desktop"; "appVersion": string; "browser": "chromium" | "firefox" | "safari" | "other"; "device": "desktop" | "tablet" | "phone" | "other"; "os": "windows" | "macos" | "linux" | "android" | "ios" | "other"; "screen": "compact" | "medium" | "expanded" };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "collaboration.comments.post": {
    params: { "action": "create" | "reply" | "resolve" | "reopen" | "delete" | "list" };
    query: undefined;
    body: { "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number }; "body": string; "documentId": string; "revision"?: number; "suggestion"?: string } | { "body": string; "threadId": string } | { "threadId": string } | { "commentId": string } | { "documentId": string } | { "anchor": null; "body": string; "documentId": string; "revision"?: number };
    success: { status: 200; body: { "id": string } | { "comments": ({ "threadId": string; "commentId": string; "position": number; "authorRole": "teacher" | "student"; "isOwn": boolean; "body": string; "anchor": { [key: string]: unknown } | null; "state": "open" | "answered" | "resolved"; "createdWindow": string; "deletedWindow": null; "kind"?: "must" | "sugg" | "q" | "praise" | null; "revision"?: number | null; "round"?: number | null; "mandatory"?: boolean; "confirmed"?: boolean; "also"?: ({ [key: string]: unknown })[]; "suggestion"?: { "suggestionId": string; "text": string; "state": "pending" | "accepted" | "rejected" } | null } | { "threadId": string; "commentId": string; "position": number; "authorRole": "teacher" | "student"; "isOwn": boolean; "body": null; "anchor": { [key: string]: unknown } | null; "state": "open" | "answered" | "resolved"; "createdWindow": string; "deletedWindow": string; "kind"?: "must" | "sugg" | "q" | "praise" | null; "revision"?: number | null; "round"?: number | null; "mandatory"?: boolean; "confirmed"?: boolean; "also"?: ({ [key: string]: unknown })[]; "suggestion"?: { "suggestionId": string; "text": string; "state": "pending" | "accepted" | "rejected" } | null })[] }; headers: {  } } | { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "conflict" | "not_found" | "unavailable";
  };
  "collaboration.revision-requests.post": {
    params: { "action": "create" | "respond" | "accept" | "reopen" | "rereview" | "withdraw" | "list" };
    query: undefined;
    body: { "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number }; "documentId": string; "instruction": string; "requestedRevision": number; "dueAt"?: string } | { "expectedSeq": number; "explanation": string; "kind": "done" | "declined"; "requestId": string; "responseRevision": number } | { "acceptedAnchor": null; "acceptedRevision": number; "expectedSeq": number; "rangeHash": null; "requestId": string } | { "acceptedAnchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number }; "acceptedRevision": number; "expectedSeq": number; "rangeHash": string; "requestId": string } | { "expectedSeq": number; "instruction": string; "requestId": string; "requestedRevision": number } | { "expectedSeq": number; "requestId": string } | { "documentId": string };
    success: { status: 200; body: { "request_id": string; "row_seq": number; "version": number; "state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "due_at"?: string | null } | { "outcome": "applied"; "row_seq": number; "version": number; "state": "open" | "responded" | "accepted" | "reopened" | "withdrawn" } | { "requests": ({ "request_id": string; "request_state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "request_version": number; "request_row_seq": number; "anchor": { [key: string]: unknown } | null; "version": number; "instruction": string; "requested_revision": number; "opened_is_own": boolean; "opened_window": string; "response_kind": "done" | "declined"; "response_explanation": string; "response_revision": number; "response_is_own": boolean; "response_window": string; "closed_as": "accepted"; "closed_is_own": boolean; "closed_window": string; "accepted_revision": number; "accepted_range_hash": string | null; "due_at"?: string | null } | { "request_id": string; "request_state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "request_version": number; "request_row_seq": number; "anchor": { [key: string]: unknown } | null; "version": number; "instruction": string; "requested_revision": number; "opened_is_own": boolean; "opened_window": string; "response_kind": "done" | "declined"; "response_explanation": string; "response_revision": number; "response_is_own": boolean; "response_window": string; "closed_as": "reopened" | "withdrawn"; "closed_is_own": boolean; "closed_window": string; "accepted_revision": null; "accepted_range_hash": null; "due_at"?: string | null } | { "request_id": string; "request_state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "request_version": number; "request_row_seq": number; "anchor": { [key: string]: unknown } | null; "version": number; "instruction": string; "requested_revision": number; "opened_is_own": boolean; "opened_window": string; "response_kind": "done" | "declined"; "response_explanation": string; "response_revision": number; "response_is_own": boolean; "response_window": string; "closed_as": null; "closed_is_own": null; "closed_window": null; "accepted_revision": null; "accepted_range_hash": null; "due_at"?: string | null } | { "request_id": string; "request_state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "request_version": number; "request_row_seq": number; "anchor": { [key: string]: unknown } | null; "version": number; "instruction": string; "requested_revision": number; "opened_is_own": boolean; "opened_window": string; "response_kind": null; "response_explanation": null; "response_revision": null; "response_is_own": null; "response_window": null; "closed_as": "accepted"; "closed_is_own": boolean; "closed_window": string; "accepted_revision": number; "accepted_range_hash": string | null; "due_at"?: string | null } | { "request_id": string; "request_state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "request_version": number; "request_row_seq": number; "anchor": { [key: string]: unknown } | null; "version": number; "instruction": string; "requested_revision": number; "opened_is_own": boolean; "opened_window": string; "response_kind": null; "response_explanation": null; "response_revision": null; "response_is_own": null; "response_window": null; "closed_as": "reopened" | "withdrawn"; "closed_is_own": boolean; "closed_window": string; "accepted_revision": null; "accepted_range_hash": null; "due_at"?: string | null } | { "request_id": string; "request_state": "open" | "responded" | "accepted" | "reopened" | "withdrawn"; "request_version": number; "request_row_seq": number; "anchor": { [key: string]: unknown } | null; "version": number; "instruction": string; "requested_revision": number; "opened_is_own": boolean; "opened_window": string; "response_kind": null; "response_explanation": null; "response_revision": null; "response_is_own": null; "response_window": null; "closed_as": null; "closed_is_own": null; "closed_window": null; "accepted_revision": null; "accepted_range_hash": null; "due_at"?: string | null })[] }; headers: {  } } | { status: 409; body: { "outcome": "conflict"; "row_seq": number; "version": number; "state": "open" | "responded" | "accepted" | "reopened" | "withdrawn" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_allowed" | "not_found" | "unavailable";
  };
  "course.aggregate.get": {
    params: { "id": string };
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "status": "suppressed" } | { "status": "available"; "started": number; "submitted": number; "stages": { "notStarted": number; "inProgress": number; "submitted": number }; "insights"?: { "milestones": ({ "assignmentId": string; "position": number; "title": string; "timing": { "status": "suppressed" } | { "status": "available"; "onTime": number; "late": number; "notSubmitted": number }; "revision": { "status": "suppressed" } | { "status": "available"; "students": number; "ofStudents": number } })[]; "timeDistribution": { "status": "suppressed" } | { "status": "available"; "earlier": number; "lastTwoDays": number; "afterDue": number } } }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "downloads.manifest.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "packages": ({ "system": "windows" | "macos"; "architecture": "x64" | "arm64"; "version": string; "url": string; "sha256": string })[] }; headers: {  } };
    errorCode: "unavailable";
  };
  "evidence.commit.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string; "clientTransactionId": string; "baseRevision": number; "segments": (string)[]; "document": string; "resolution"?: { "kind": "keep_local"; "conflictBaseRevision": number } };
    success: { status: 200; body: { "status": "committed" | "duplicate"; "duplicate"?: true; "revision": number; "receipt": { "status": "signed"; "signedReceipt": { "payload": { "receiptSchema": "ductus-evidence-receipt-v2"; "receiptId": string; "evidencePackageId": string; "documentId": string; "sessionId": string; "segmentId": string; "segmentHash": string; "predecessorSegmentHash": string | null; "previousReceiptId": string | null; "evidenceSchema": "ductus-evidence-segment-v2" | "ductus-evidence-segment-v3"; "evidenceProfileId": string; "sequenceFrom": number; "sequenceTo": number; "eventCount": number; "payloadBytes": number; "acceptedAt": string; "revision": number; "clientTransactionId": string; "evidenceDomainId": string; "principalId": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } } }; headers: {  } } | { status: 202; body: { "status": "committed" | "duplicate"; "duplicate"?: true; "revision": number; "receipt": { "status": "pending_signature" } }; headers: { "retry-after"?: string } };
    errorCode: "forbidden" | "upgrade_required" | "unsupported_media_type" | "unauthenticated" | "too_large" | "timeout" | "bad_request" | "invalid" | "not_found" | "not_accepting" | "stale_base" | "chain_conflict" | "not_continuous" | "txid_reused" | "document_mismatch" | "unavailable";
  };
  "evidence.open.post": {
    params: undefined;
    query: undefined;
    body: { "assignmentId": string; "start"?: boolean };
    success: { status: 200; body: { "status": "opened"; "documentId": string; "evidenceProfileId": string; "currentRevision": number; "documentHash": string; "headSegmentHash": string | null; "lastSequenceTo": number; "schemaVersion"?: 1 | 2 | 3; "workSchemaVersion"?: 1 | 2 | 3 | 4; "revisionZeroHash"?: string; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet"; "slidesSchemaVersion"?: 1; "sheetSchemaVersion"?: 1; "document": string; "receiptKeys": ({ "algorithm": "Ed25519" | "ECDSA_P256_SHA256" | "RSA_PSS_SHA256"; "keyId": string; "keyVersion": string; "encoding": "spki-der"; "keyBase64Url": string; "evidenceDomainId": string; "purpose": "receipt"; "validFrom": string; "validTo": string | null; "revokedAt": string | null })[]; "submitted": boolean; "lastSignedAt"?: string | null }; headers: {  } };
    errorCode: "forbidden" | "upgrade_required" | "unsupported_media_type" | "unauthenticated" | "too_large" | "timeout" | "bad_request" | "invalid" | "not_found" | "not_accepting" | "not_started" | "unavailable";
  };
  "evidence.replay.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string; "from": 0 } | { "documentId": string; "from": number; "head": { "segmentHash": string; "segmentCount": number } };
    success: { status: 200; body: { "replayFormat": "ductus-evidence-replay-v1"; "segmentCount": number; "head": { "segmentHash": string; "segmentCount": number } | null; "from": number; "next": number | null; "startDocument": string | null; "segments": (string)[]; "resumeDocuments": { [key: string]: string }; "resolutions"?: { [key: string]: { "kind": "keep_local"; "conflictBaseRevision": number } }; "sessions"?: ({ "number": number; "firstIndex": number; "lastIndex": number; "startedAt": string; "endedAt": string })[] }; headers: {  } };
    errorCode: "forbidden" | "upgrade_required" | "unsupported_media_type" | "unauthenticated" | "too_large" | "timeout" | "bad_request" | "invalid" | "not_found" | "record_changed" | "unavailable";
  };
  "institution.academic-years.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "years": (string)[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.acknowledgment.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "versionNo": number; "fingerprint": string };
    success: { status: 200; body: { "acknowledgedAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_assignment_id" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "conflict" | "notice_changed" | "unavailable";
  };
  "institution.admin-courses.get": {
    params: undefined;
    query: { "academicYear": string };
    body: undefined;
    success: { status: 200; body: { "academicYear": string; "courses": ({ "courseId": string; "name": string; "students": number; "holder": { "personId": string; "name": { "givenName": string; "familyName": string } | null } | null; "team": ({ "personId": string; "name": { "givenName": string; "familyName": string } | null })[]; "groups": ({ "groupId": string; "name": string; "students": number; "teachers": ({ "personId": string; "name": { "givenName": string; "familyName": string } | null })[] })[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.assignment-versions.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "expectedVersion": number; "title": string; "instructions": string; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "opensAt": string; "dueAt": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "importAllowed": boolean; "wordMin": number | null; "wordMax": number | null; "aiPurposeReasons"?: { "formatting"?: string; "proofreading"?: string; "literature_search"?: string; "transcription"?: string; "translation"?: string }; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet" };
    success: { status: 201; body: { "assignmentId": string; "versionNo": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable" | "version_conflict";
  };
  "institution.config-versions.post": {
    params: undefined;
    query: undefined;
    body: { "expectedVersion": number; "citationStyle": "fpzg"; "workLanguages": ("hr" | "en")[]; "defaultWorkLanguage": "hr" | "en" };
    success: { status: 201; body: { "version": number; "effectiveFrom": string; "rules": { "citationStyle": "fpzg"; "workLanguages": ("hr" | "en")[]; "defaultWorkLanguage": "hr" | "en" } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "conflict" | "unavailable";
  };
  "institution.config.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "current": { "version": number; "effectiveFrom": string; "rules": { "citationStyle": "fpzg"; "workLanguages": ("hr" | "en")[]; "defaultWorkLanguage": "hr" | "en" } } | null; "versions": ({ "version": number; "effectiveFrom": string; "rules": { "citationStyle": "fpzg"; "workLanguages": ("hr" | "en")[]; "defaultWorkLanguage": "hr" | "en" } })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.courses.post": {
    params: undefined;
    query: undefined;
    body: { "name": string; "academicYear": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged" };
    success: { status: 200; body: { "id": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "conflict" | "unavailable";
  };
  "institution.enrollment-code-revocation.post": {
    params: { "courseId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "revoked": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "institution.enrollment-code-state.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "current": { "validUntil": string } | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "not_found" | "unavailable";
  };
  "institution.enrollment-code.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "validUntil": string };
    success: { status: 200; body: { "code": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "institution.enrollments.post": {
    params: undefined;
    query: undefined;
    body: { "code": string };
    success: { status: 200; body: { "courseId": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "refused" | "too_many_attempts" | "forbidden" | "unavailable";
  };
  "institution.origin-threshold.delete": {
    params: { "origin": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown" };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.origin-threshold.put": {
    params: { "origin": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown" };
    query: undefined;
    body: { "thresholdPercent": number; "strictness": "hard" | "soft" };
    success: { status: 200; body: { "changed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.origin-thresholds.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "thresholds": ({ "origin": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown"; "thresholdPercent": number; "strictness": "hard" | "soft" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.role-confirmation.post": {
    params: { "teacherId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "confirmed": true }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable" | "not_found";
  };
  "institution.role-revocation.post": {
    params: { "teacherId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "revoked": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "institution.student-removal.post": {
    params: { "courseId": string; "studentId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "removed": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "institution.student-return.post": {
    params: { "courseId": string; "studentId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "allowed": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "unavailable";
  };
  "institution.student-work-language.post": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: { "language": "hr" | "en" | null };
    success: { status: 200; body: { "language": "hr" | "en" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "conflict" | "unavailable";
  };
  "institution.teacher-roles.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "pending": ({ "personId": string; "name": { "givenName": string; "familyName": string } | null; "revokedAt": string | null })[]; "confirmed": ({ "personId": string; "name": { "givenName": string; "familyName": string } | null; "confirmedAt": string; "forReview": boolean })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.work-language.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "expectedVersion": number; "language": "hr" | "en" };
    success: { status: 200; body: { "version": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "conflict" | "unavailable";
  };
  "institution.work-work-language.post": {
    params: { "assignmentId": string; "documentId": string };
    query: undefined;
    body: { "language": "hr" | "en" | null };
    success: { status: 200; body: { "language": "hr" | "en" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "conflict" | "unavailable";
  };
  "live.document.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { [key: string]: unknown }; headers: { "etag"?: string } } | { status: 204; body: undefined; headers: {  } } | { status: 304; body: undefined; headers: { "etag"?: string } };
    errorCode: "forbidden" | "unauthorized" | "not_found" | "invalid_document" | "unavailable";
  };
  "live.document.put": {
    params: { "documentId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "outcome": "accepted" | "unchanged"; "token": string }; headers: {  } } | { status: 409; body: { "outcome": "conflict"; "token": string | null }; headers: {  } };
    errorCode: "forbidden" | "unsupported_media_type" | "unauthorized" | "precondition_required" | "not_found" | "too_large" | "timeout" | "bad_request" | "invalid_document" | "unavailable";
  };
  "mentorship.key-dates.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "dates": ({ "kind": "deadline"; "id": string; "at": string } | { "kind": "milestone"; "id": string; "at": string; "title": string } | { "kind": "consultation"; "id": string; "at": string; "state": "requested" | "countered" | "confirmed" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "mentorship.notes.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "notes": ({ "id": string; "body": string; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "forbidden";
  };
  "mentorship.notes.post": {
    params: { "id": string };
    query: undefined;
    body: { "body": string };
    success: { status: 201; body: { "id": string; "body": string; "createdAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "mentorship.request-approve.post": {
    params: { "requestId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "requestId": string; "state": "approved"; "mentorshipId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "mentorship.request-decline.post": {
    params: { "requestId": string };
    query: undefined;
    body: { "reason"?: string };
    success: { status: 200; body: { "requestId": string; "state": "declined" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "notifications.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "kind": "assignment_version" | "course_handover" | "comment_posted" | "submission_recorded" | "deadline_reminder"; "targetId": string; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "notifications.read.post": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error";
  };
  "platform.health.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "status": "ok"; "version"?: string; "state"?: "ok" | "degraded"; "apiVersion"?: string; "serverVersion"?: string; "minClientVersion"?: string }; headers: {  } };
    errorCode: never;
  };
  "platform.ready.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "status": "ready"; "capabilities": { "database"?: "ok" | "nedostupno" | "nije_konfigurirano"; "storage"?: "ok" | "nedostupno" | "nije_konfigurirano"; "signing"?: "ok" | "nedostupno" | "nije_konfigurirano"; "queue"?: "ok" | "nedostupno" | "nije_konfigurirano" } }; headers: {  } };
    errorCode: "unavailable" | "draining";
  };
  "profile.interface-locale.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "locale": "hr" | "en" | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "profile.interface-locale.post": {
    params: undefined;
    query: undefined;
    body: { "locale": "hr" | "en" };
    success: { status: 200; body: { "locale": "hr" | "en" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "unsupported_media_type" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unauthorized" | "invalid_input" | "unavailable";
  };
  "profile.staff-affiliation.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "confirmed": true; "source": "hrEduPersonAffiliation" | "eduPersonAffiliation" | "eduPersonScopedAffiliation"; "confirmedAt": string } | { "confirmed": false; "code": "staff_affiliation_missing" }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "projection.process-summary-details.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string };
    success: { status: 200; body: { "summary": { "summaryFormat": "ductus-process-summary-v1"; "sessions": { "evidenceKind": "observed"; "breakAboveMinutes": number; "count": number; "items": ({ "from": string; "to": string })[] }; "pastes": { "evidenceKind": "observed"; "listedAboveCharacters": number; "listed": ({ "at": { "from": string; "to": string }; "characters": number; "origin": "not_observed" })[]; "smallerCount": number }; "gaps": { "evidenceKind": "observed"; "items": ({ "previousEndedAt": string; "nextStartedAt": string })[] }; "recordState": "complete" | "has_gaps" }; "activeEditingMinutes": number; "keyEvents": ({ "kind": "import" | "ai-transfer"; "at": { "from": string; "to": string } })[]; "largestPasteCharacters"?: number; "deletionCount"?: number; "sessionWords"?: ({ "from": string; "to": string; "wordsAdded"?: number; "wordsDeleted"?: number })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "projection.process-summary.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string };
    success: { status: 200; body: { "summaryFormat": "ductus-process-summary-v1"; "sessions": { "evidenceKind": "observed"; "breakAboveMinutes": number; "count": number; "items": ({ "from": string; "to": string })[] }; "pastes": { "evidenceKind": "observed"; "listedAboveCharacters": number; "listed": ({ "at": { "from": string; "to": string }; "characters": number; "origin": "not_observed" })[]; "smallerCount": number }; "gaps": { "evidenceKind": "observed"; "items": ({ "previousEndedAt": string; "nextStartedAt": string })[] }; "recordState": "complete" | "has_gaps" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "settings.catalogue.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "keys": ({ "key": string; "levels": ("personal" | "course" | "institution" | "system" | "network_security")[]; "kind": "boolean" | "integer" | "enum"; "default": boolean | number | string; "min"?: number; "max"?: number; "values"?: (string)[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "settings.values.get": {
    params: undefined;
    query: { "level": "personal" | "course" | "institution" | "system" | "network_security"; "course"?: string };
    body: undefined;
    success: { status: 200; body: { "level": "personal" | "course" | "institution" | "system" | "network_security"; "course": string | null; "values": ({ "key": string; "value": boolean | number | string | null; "bound": { "locked": true } | { "min"?: number; "max"?: number } | null; "updatedAt": string })[]; "inherited": ({ "key": string; "value": boolean | number | string; "source": "personal" | "course" | "institution" | "system" | "network_security" | "default"; "bound": { "locked": true } | { "min"?: number; "max"?: number } | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "settings.values.put": {
    params: undefined;
    query: undefined;
    body: { "level": "personal" | "course" | "institution" | "system" | "network_security"; "course": string | null; "key": string; "value": boolean | number | string | null; "locked": boolean; "min": number | null; "max": number | null };
    success: { status: 200; body: { "key": string; "value": boolean | number | string | null; "bound": { "locked": true } | { "min"?: number; "max"?: number } | null; "changed": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "unsupported_media_type" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unauthorized" | "not_found" | "bound_crossed" | "invalid_input" | "unavailable";
  };
  "sources.lookup.post": {
    params: undefined;
    query: undefined;
    body: { "kind": "doi" | "isbn"; "identifier": string };
    success: { status: 200; body: { "source": { "type": "book" | "chapter" | "article" | null; "title": string; "authors": ({ "name": string; "family"?: string; "given"?: string })[]; "year"?: number; "journal"?: string; "bookTitle"?: string; "publisher"?: string; "place"?: string; "volume"?: string; "issue"?: string; "pages"?: string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_input" | "unavailable" | "timeout";
  };
  "student-work.start.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "workId": string; "rulesVersion": number | null; "language": "hr" | "en"; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "student-work.works.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "works": ({ "workId": string; "assignmentId": string; "assignmentTitle": string; "courseId": string; "courseName": string; "academicYear": string; "dueAt": string; "state": "in_progress" | "submitted"; "revision": number; "submittedAt": string | null; "language": "hr" | "en"; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet"; "noticeChangedSinceSeen"?: boolean; "afterDeadline"?: boolean; "facultyExamTerm"?: { "name": string; "startsOn": string; "sourceUrl": string } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "student.access-log.get": {
    params: { "documentId": string };
    query: { "beforeAt"?: string; "beforeId"?: string; [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "id": string; "at": string; "role": "teacher" | "mentor" | "seminar_teacher" | "unknown"; "surface": "live_view" | "process_summary" | "fast_path" | "replay" | "submitted_text" | "unknown"; "reader": { "givenName": string; "familyName": string } | null })[]; "next": { "beforeAt": string; "beforeId": string } | null; "continued": boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.assignment-work.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignments": ({ "assignmentId": string; "workState": "not_started" | "in_progress" | "submitted"; "lateException"?: { "untilAt": string } })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "student.assistant-conversation.get": {
    params: { "conversationId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "conversationId": string; "messages": ({ "seq": number; "id": string; "requestId": string; "role": "student_paragraph" | "provider_response"; "content": string; "contentSha256": string; "createdAt": string; "requestState": "rejected" | "reserved" | "sent" | "completed" | "provider_failed" | "outcome_unknown" | "settled" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.assistant-request.post": {
    params: undefined;
    query: undefined;
    body: { "assignmentId": string; "conversationId": string | null; "purposeCatalogVersion": number; "purposeKey": string; "paragraph": string };
    success: { status: 200; body: { "outcome": "completed"; "requestId": string; "conversationId": string; "response": { "id": string; "text": string } } | { "outcome": "idempotency_conflict" | "forbidden" | "ai_disabled" | "purpose_not_allowed" | "budget_exceeded" | "in_progress" | "request_outcome_unknown" | "provider_failed"; "requestId": string | null; "conversationId": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "precondition_required" | "invalid_input" | "unavailable";
  };
  "student.deadline-history.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "extensions": ({ "id": string; "scope": "one" | "all"; "previousDueAt": string; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" | "all"; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.declaration-attachments.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "invalid_input" | "unavailable" | "unsupported_media_type" | "already_submitted" | "too_many_attachments" | "attachments_too_large";
  };
  "student.declaration.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" | "draft" | "confirmed" | "stale" | "bound"; "submitted": boolean; "currentRevision": number | null; "version": number; "formText": string | null; "currentForm": { "formId": string; "formVersion": number; "formSha256": string; "text": string } | null; "draft": { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used" | null; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string })[]; "externalAttachmentIds": (string)[] }; "confirm": boolean } | null; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string } | null; "declarationSha256": string | null; "uploads": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string })[]; "declarationRequired"?: boolean; "teacherQuestion"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null; "mismatchExplanation"?: string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.declaration.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; [key: string]: unknown }; "ai": { "use": "used" | "not_used" | null; [key: string]: unknown }; "confirm": boolean; "questionAnswer"?: { "questionId": string; "text": string } | null };
    success: { status: 200; body: { "state": "none" | "draft" | "confirmed" | "stale" | "bound"; "submitted": boolean; "currentRevision": number | null; "version": number; "formText": string | null; "currentForm": { "formId": string; "formVersion": number; "formSha256": string; "text": string } | null; "draft": { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used" | null; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string })[]; "externalAttachmentIds": (string)[] }; "confirm": boolean } | null; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string } | null; "declarationSha256": string | null; "uploads": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string })[]; "declarationRequired"?: boolean; "teacherQuestion"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null; "mismatchExplanation"?: string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "invalid_input" | "unavailable" | "invalid_json" | "unsupported_media_type" | "invalid_attachment" | "already_submitted" | "form_outdated" | "incomplete" | "declaration_conflict" | "stale_revision" | "mandatory_attachment_missing" | "attachment_stale";
  };
  "student.portable-record.get": {
    params: { "submissionId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string; "x-content-sha256"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.receipt-pdf.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "filename": "potvrda-predaje.pdf"; "pdfBase64": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.source-proof-image.get": {
    params: { "assignmentId": string; "sourceId": string; "proofId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: Blob; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.source-proofs.get": {
    params: { "assignmentId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "proofs": ({ "id": string; "page": string; "note": string | null; "imagePath": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.source-proofs.post": {
    params: { "assignmentId": string; "sourceId": string };
    query: undefined;
    body: { "image": Blob; "page": string; "note"?: string };
    success: { status: 201; body: { "id": string; "page": string; "note": string | null; "imagePath": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_input";
  };
  "student.submission-history.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "withdrawalAllowed": boolean; "dueAt": string; "events": ({ "kind": "submission"; "id": string; "attempt": number; "submissionId": string; "revision": number; "at": string; "afterDeadline": boolean; "receipt": { "payload": { "receiptSchema": "ductus-submission-receipt-v2"; "submissionId": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "evidencePackageId": string; "revision": number; "artifactSha256": string; "evidenceHeadSegmentHash": string; "evidenceRecord": "continuous" | "with_gaps"; "requestedAt": string; "dueAt": string; "afterDeadline": boolean; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } | null } | { "kind": "withdrawal"; "id": string; "attempt": number; "submissionId": string; "revision": number; "at": string; "receipt": { "payload": { "receiptSchema": "ductus-submission-withdrawal-receipt-v1"; "withdrawalId": string; "submissionId": string; "submissionReceiptSha256": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "withdrawnAt": string; "dueAt": string; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.submission-notes.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "notes": ({ "id": string; "text": string; "createdAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.submission-notes.post": {
    params: undefined;
    query: undefined;
    body: { "assignmentId": string; "text": string };
    success: { status: 201; body: { "id": string; "text": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "student.submission.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" } | { "state": "ceka"; "revision": number; "requestedAt": string } | { "state": "potvrdeno"; "receipt": { "payload": { "receiptSchema": "ductus-submission-receipt-v2"; "submissionId": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "evidencePackageId": string; "revision": number; "artifactSha256": string; "evidenceHeadSegmentHash": string; "evidenceRecord": "continuous" | "with_gaps"; "requestedAt": string; "dueAt": string; "afterDeadline": boolean; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.work-sources.delete": {
    params: { "assignmentId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "student.work-sources.put": {
    params: { "assignmentId": string; "sourceId": string };
    query: undefined;
    body: { "record": { [key: string]: unknown }; "doi"?: string | null; "isbn"?: string | null; "undated"?: boolean };
    success: { status: 200; body: { "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "requirement": "recommended" | "required" | null; "createdAt": string; "updatedAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "student.work-sources.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "sources": ({ "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "requirement": "recommended" | "required" | null; "createdAt": string; "updatedAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "submission.submit.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string; "revision": number };
    success: { status: 200; body: { "status": "submitted"; "receipt": { "payload": { "receiptSchema": "ductus-submission-receipt-v2"; "submissionId": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "evidencePackageId": string; "revision": number; "artifactSha256": string; "evidenceHeadSegmentHash": string; "evidenceRecord": "continuous" | "with_gaps"; "requestedAt": string; "dueAt": string; "afterDeadline": boolean; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } }; headers: {  } };
    errorCode: "forbidden" | "upgrade_required" | "unsupported_media_type" | "unauthenticated" | "too_large" | "timeout" | "bad_request" | "invalid" | "not_found" | "blocked" | "stale_revision" | "already_requested" | "not_acknowledged" | "not_open" | "unavailable";
  };
  "support.problem-report.post": {
    params: undefined;
    query: undefined;
    body: { "appVersion": string; "browser": { "family": "chromium" | "firefox" | "safari" | "other"; "major": number | null }; "category": "technical" | "account" | "course"; "description": string; "route": string | null; "syncState": "EDITING" | "SAVING_LOCAL" | "LOCAL_DURABLE" | "SYNCING" | "SYNCED" | "CONFLICT" | "ERROR" | "RECOVERY_REQUIRED" | null };
    success: { status: 201; body: { "reference": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "too_many_reports" | "unavailable";
  };
  "support.problem-reports.post": {
    params: undefined;
    query: undefined;
    body: { "category": "technical" | "account" | "course"; "description": string; "appVersion": string; "courseId"?: string };
    success: { status: 201; body: { "reference": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "too_many_reports" | "unavailable";
  };
  "teacher.access.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "access": "allowed" | "denied"; "scope": string }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.assignment-grade.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "eligible": true }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "practice_assignment" | "unavailable";
  };
  "teacher.assignment-submissions.post": {
    params: undefined;
    query: undefined;
    body: { "assignmentIds": (string)[] };
    success: { status: 200; body: { "assignments": ({ "assignmentId": string; "submissions": ({ "studentId": string; "documentId": string | null; "submitted": false; "revision": null; "requestedMinute": null; "afterDeadline": null } | { "studentId": string; "documentId": string | null; "submitted": true; "revision": number; "requestedMinute": string; "afterDeadline": boolean })[] })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "unauthorized" | "unsupported_media_type" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.comment-bank.delete": {
    params: { "entryId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.comment-bank.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "entries": ({ "id": string; "kind": "must" | "sugg" | "q" | "praise"; "text": string; "label"?: string | null; "createdAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "teacher.comment-bank.post": {
    params: undefined;
    query: undefined;
    body: { "text": string; "kind": "must" | "sugg" | "q" | "praise"; "label"?: string | null };
    success: { status: 201; body: { "id": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.course-students.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "students": ({ "studentId": string; "givenName": string; "familyName": string; "groupName": string | null; "assignments": ({ "assignmentId": string; "documentId": string | null; "workState": "not_started" | "in_progress" | "submitted"; "title"?: string; "workType"?: "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis" })[] } | { "studentId": string; "givenName": null; "familyName": null; "groupName": string | null; "assignments": ({ "assignmentId": string; "documentId": string | null; "workState": "not_started" | "in_progress" | "submitted"; "title"?: string; "workType"?: "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis" })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.courses.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "courses": ({ "id": string; "name": string; "academicYear": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "assignments": ({ "id": string; "title": string; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "opensAt": string; "dueAt": string; "currentVersion": number; "enrolledStudents": number; "requestKey"?: string | null })[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.declaration.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none"; "payload": null; "declarationSha256": null; "question"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null } | { "state": "bound"; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string }; "declarationSha256": string; "question"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.fast-path.post": {
    params: undefined;
    query: undefined;
    body: { "assignmentId": string };
    success: { status: 200; body: { "kind": "ok"; "students": ({ "id": string; "givenName": string; "surname": string; "documentId": null; "work": "notice_pending"; "lastChangeAt": null; "record": null } | { "id": string; "givenName": string; "surname": string; "documentId": string; "work": "writing" | "submitted"; "lastChangeAt": string | null; "record": { "pastesWithoutSource": number; "blocks": ({ "kind": "heading" | "paragraph" | "bulletItem" | "quote"; "text": string })[]; "summary": { "summaryFormat": "ductus-process-summary-v1"; "sessions": { "evidenceKind": "observed"; "breakAboveMinutes": number; "count": number; "items": ({ "from": string; "to": string })[] }; "pastes": { "evidenceKind": "observed"; "listedAboveCharacters": number; "listed": ({ "at": { "from": string; "to": string }; "characters": number; "origin": "not_observed" })[]; "smallerCount": number }; "gaps": { "evidenceKind": "observed"; "items": ({ "previousEndedAt": string; "nextStartedAt": string })[] }; "recordState": "complete" | "has_gaps" } } } | { "id": string; "givenName": null; "surname": null; "documentId": null; "work": "notice_pending"; "lastChangeAt": null; "record": null } | { "id": string; "givenName": null; "surname": null; "documentId": string; "work": "writing" | "submitted"; "lastChangeAt": string | null; "record": { "pastesWithoutSource": number; "blocks": ({ "kind": "heading" | "paragraph" | "bulletItem" | "quote"; "text": string })[]; "summary": { "summaryFormat": "ductus-process-summary-v1"; "sessions": { "evidenceKind": "observed"; "breakAboveMinutes": number; "count": number; "items": ({ "from": string; "to": string })[] }; "pastes": { "evidenceKind": "observed"; "listedAboveCharacters": number; "listed": ({ "at": { "from": string; "to": string }; "characters": number; "origin": "not_observed" })[]; "smallerCount": number }; "gaps": { "evidenceKind": "observed"; "items": ({ "previousEndedAt": string; "nextStartedAt": string })[] }; "recordState": "complete" | "has_gaps" } } })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "unauthorized" | "unsupported_media_type" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.mentorship.get": {
    params: { "mentorshipId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "work": { "mentorshipId": string; "assignmentId": string; "documentId": null; "student": { "givenName": string; "familyName": string } | null; "title": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "workState": "not_started" } | { "mentorshipId": string; "assignmentId": string; "documentId": string; "student": { "givenName": string; "familyName": string } | null; "title": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "workState": "in_progress" | "submitted" } }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.mentorships.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "works": ({ "mentorshipId": string; "assignmentId": string; "documentId": null; "student": { "givenName": string; "familyName": string } | null; "title": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "workState": "not_started" } | { "mentorshipId": string; "assignmentId": string; "documentId": string; "student": { "givenName": string; "familyName": string } | null; "title": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "workState": "in_progress" | "submitted" })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.receipt-pdf.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "filename": "potvrda-predaje.pdf"; "pdfBase64": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.submission-detail.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "studentId": string; "revision": number; "late": boolean; "document": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.submissions.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "submissions": ({ "studentId": string; "documentId": string | null; "submitted": false; "revision": null; "requestedMinute": null; "afterDeadline": null } | { "studentId": string; "documentId": string | null; "submitted": true; "revision": number; "requestedMinute": string; "afterDeadline": boolean })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "work.access.get": {
    params: { "documentId": string };
    query: { "beforeAt"?: string; "beforeId"?: string; [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "days": ({ "date": string; "entries": ({ "id": string; "at": string; "role": "teacher" | "mentor" | "seminar_teacher" | "unknown"; "surface": "live_view" | "process_summary" | "fast_path" | "replay" | "submitted_text" | "declaration" | "unknown"; "reader": { "givenName": string; "familyName": string } | null })[] })[]; "next": { "beforeAt": string; "beforeId": string } | null; "continued": boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.attachments.get": {
    params: { "attachmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "attachmentId": string; "attachmentSha256": string; "mediaType": "image/png" | "image/jpeg"; "byteSize": number; "pixelWidth": number | null; "pixelHeight": number | null; "imageBase64": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.attachments.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "imageBase64": string };
    success: { status: 200; body: { "attachmentId": string; "attachmentSha256": string; "mediaType": "image/png" | "image/jpeg"; "byteSize": number; "pixelWidth": number | null; "pixelHeight": number | null; "created": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input";
  };
  "work.changes-since-review.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "reviewedRevision": number | null; "currentRevision": number; "fromRevision"?: number | null; "toRevision"?: number | null; "changed": boolean; "blocks": ({ "kind": "paragraph" | "bulletItem" | "quote"; "text": string; "change": "unchanged" | "removed" | "added" } | { "kind": "heading"; "level": number; "text": string; "change": "unchanged" | "removed" | "added" })[]; "moves"?: ({ "nodeId": string; "state": "moved" | "changed"; "from": { "position": number; "heading": string | null }; "to": { "position": number; "heading": string | null } })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.comment-draft.delete": {
    params: { "commentId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "work.comment-drafts.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "drafts": ({ "threadId": string; "commentId": string; "position": number; "text": string; "anchor": { [key: string]: unknown } | null; "state": "open" | "answered" | "resolved"; "createdWindow": string; "kind"?: "must" | "sugg" | "q" | "praise" | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.comment-drafts.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "text": string; "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number } } | { "threadId": string; "text": string };
    success: { status: 201; body: { "threadId": string } | { "commentId": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "work.comments.publish.post": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "published": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "work.direct-edit.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "mode": "suggestions" | "direct"; "changedAt": string | null; "record": ({ "kind": "mode"; "source": "student"; "mode": "suggestions" | "direct"; "at": string } | { "kind": "teacher_edit"; "source": "teacher"; "bytes": number; "at": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.direct-edit.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "mode": "suggestions" | "direct" };
    success: { status: 200; body: { "outcome": "applied" | "unchanged"; "mode": "suggestions" | "direct"; "changedAt": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.event-disputes.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "disputes": ({ "disputeId": string; "kind": "amendment" | "dispute"; "eventId": string; "text": string; "createdAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.event-disputes.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "kind": "amendment" | "dispute"; "eventId": string; "text": string };
    success: { status: 201; body: { "disputeId": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.export.get": {
    params: { "documentId": string };
    query: { "format": "docx" | "pdf"; "versionId"?: string };
    body: undefined;
    success: { status: 200; body: Blob; headers: { "x-export-snapshot-sha256"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "work.imports.confirm.post": {
    params: { "documentId": string; "importId": string };
    query: undefined;
    body: { "importId": string; "manifestSha256": string };
    success: { status: 200; body: { "importId": string; "eventId": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "import_not_found" | "import_manifest_mismatch" | "import_expired" | "import_not_allowed" | "import_revision_changed" | "unavailable";
  };
  "work.imports.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "fileBase64": string; "fileName": string | null };
    success: { status: 201; body: { "importId": string; "manifestSha256": string; "source": "import"; "evidenceKind": "imported"; "fileFormat": "docx" | "pdf"; "content": { "schemaVersion": 2; "nodes": ({ "type": "paragraph"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "heading"; "id": string; "level": 1 | 2 | 3; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "bulletItem"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "quote"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] })[]; "sources": ({  })[] }; "traces": ({ "traceKind": "comment" | "deletion" | "insertion"; "count": number })[]; "rawByteLength": number; "fileName": string | null; "baseRevision": number; "expiresAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "invalid_document" | "pdf_no_text_layer" | "import_not_allowed" | "not_found" | "unavailable";
  };
  "work.interview-appointment.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "consultationSlotId": string } | { "place": string; "at": string };
    success: { status: 200; body: { "invitedAt": string | null; "questions": ({ "id": string; "paragraphRef": string | null; "questionText": string; "createdAt": string; "mine": boolean })[]; "explanations": ({ "id": string; "questionId": string | null; "text": string; "createdAt": string })[]; "appointment": { "consultationSlotId": string; "startsAt": string } | { "place": string; "at": string } | null; "heldOn": string | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input" | "conflict";
  };
  "work.interview-explanations.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "questionId"?: string | null; "text": string };
    success: { status: 201; body: { "id": string; "questionId": string | null; "text": string; "createdAt": string }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input";
  };
  "work.interview-held.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "date": string };
    success: { status: 200; body: { "invitedAt": string | null; "questions": ({ "id": string; "paragraphRef": string | null; "questionText": string; "createdAt": string; "mine": boolean })[]; "explanations": ({ "id": string; "questionId": string | null; "text": string; "createdAt": string })[]; "appointment": { "consultationSlotId": string; "startsAt": string } | { "place": string; "at": string } | null; "heldOn": string | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input" | "conflict";
  };
  "work.interview-invite.post": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "invitedAt": string | null; "questions": ({ "id": string; "paragraphRef": string | null; "questionText": string; "createdAt": string; "mine": boolean })[]; "explanations": ({ "id": string; "questionId": string | null; "text": string; "createdAt": string })[]; "appointment": { "consultationSlotId": string; "startsAt": string } | { "place": string; "at": string } | null; "heldOn": string | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "conflict";
  };
  "work.interview-pdf.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "filename": "priprema-za-razgovor.pdf"; "pdfBase64": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "work.interview-questions.delete": {
    params: { "documentId": string; "questionId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site";
  };
  "work.interview-questions.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "paragraphRef"?: string | null; "questionText": string };
    success: { status: 201; body: { "id": string; "paragraphRef": string | null; "questionText": string; "createdAt": string; "mine": boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input";
  };
  "work.interview.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "invitedAt": string | null; "questions": ({ "id": string; "paragraphRef": string | null; "questionText": string; "createdAt": string; "mine": boolean })[]; "explanations": ({ "id": string; "questionId": string | null; "text": string; "createdAt": string })[]; "appointment": { "consultationSlotId": string; "startsAt": string } | { "place": string; "at": string } | null; "heldOn": string | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.milestone-states.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "milestones": ({ "id": string; "title": string; "description": string; "dueAt": string | null; "state": "not_submitted" | "submitted" | "revision_requested" | "approved"; "everSubmitted": boolean; "submittedRevisionId": number | null; "submittedAt": string | null; "revisionComment": string | null; "revisionDueAt": string | null; "revisionRequestedAt": string | null; "approvedAt": string | null; "approvalMessage": string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.milestones.approve.post": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: { "message"?: string };
    success: { status: 200; body: { "id": string; "title": string; "description": string; "dueAt": string | null; "state": "not_submitted" | "submitted" | "revision_requested" | "approved"; "everSubmitted": boolean; "submittedRevisionId": number | null; "submittedAt": string | null; "revisionComment": string | null; "revisionDueAt": string | null; "revisionRequestedAt": string | null; "approvedAt": string | null; "approvalMessage": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.milestones.delete": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "forbidden" | "conflict";
  };
  "work.milestones.details.patch": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: { "dueAt"?: string; "title"?: string };
    success: { status: 200; body: { "id": string; "title": string; "description": string; "dueAt": string | null; "state": "not_submitted" | "submitted" | "revision_requested" | "approved"; "everSubmitted": boolean; "submittedRevisionId": number | null; "submittedAt": string | null; "revisionComment": string | null; "revisionDueAt": string | null; "revisionRequestedAt": string | null; "approvedAt": string | null; "approvalMessage": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.milestones.request-revision.post": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: { "comment": string; "revisionDueAt"?: string };
    success: { status: 200; body: { "id": string; "title": string; "description": string; "dueAt": string | null; "state": "not_submitted" | "submitted" | "revision_requested" | "approved"; "everSubmitted": boolean; "submittedRevisionId": number | null; "submittedAt": string | null; "revisionComment": string | null; "revisionDueAt": string | null; "revisionRequestedAt": string | null; "approvedAt": string | null; "approvalMessage": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.milestones.submit.post": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "id": string; "title": string; "description": string; "dueAt": string | null; "state": "not_submitted" | "submitted" | "revision_requested" | "approved"; "everSubmitted": boolean; "submittedRevisionId": number | null; "submittedAt": string | null; "revisionComment": string | null; "revisionDueAt": string | null; "revisionRequestedAt": string | null; "approvedAt": string | null; "approvalMessage": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "forbidden" | "conflict";
  };
  "work.origin-composition.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "parts": ({ "kind": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown"; "percent": number; "characters"?: number; "changes"?: number })[]; "basis"?: { "characters": number; "changes": number } }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.origin-thresholds.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "comparison": ({ "origin": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown"; "state": "in_line" | "for_review" | "exceeded"; "measuredPercent"?: number; "thresholdPercent"?: number })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.review.post": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "reviewedRevision": number; "reviewedAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "work.source-notes.delete": {
    params: { "id": string; "sourceId": string };
    query: { "noteId": string };
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_input";
  };
  "work.source-notes.patch": {
    params: { "id": string; "sourceId": string };
    query: undefined;
    body: { "noteId": string; "quote"?: string | null; "page"?: string | null; "note"?: string | null };
    success: { status: 200; body: { "id": string; "quote": string | null; "page": string | null; "note": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.source-notes.post": {
    params: { "id": string; "sourceId": string };
    query: undefined;
    body: { "quote"?: string | null; "page"?: string | null; "note"?: string | null };
    success: { status: 201; body: { "id": string; "quote": string | null; "page": string | null; "note": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.version.get": {
    params: { "documentId": string; "revision": string };
    query: { "compareFrom"?: string };
    body: undefined;
    success: { status: 200; body: { "revision": number; "document": string; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet"; "sameAsSubmitted"?: boolean } | { "from": number; "to": number; "blocks": ({ "kind": "paragraph" | "bulletItem" | "quote"; "change": "unchanged" | "removed" | "added"; "text": string } | { "kind": "heading"; "level": number; "change": "unchanged" | "removed" | "added"; "text": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "student.course-literature.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "sources": ({ "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "createdAt": string; "updatedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.source-proof-requests.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "proofRequests": ({ "id": string; "sourceId": string; "instruction": string; "dueAt": string; "createdAt": string; "closedAt": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.course-literature.delete": {
    params: { "courseId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.course-literature.put": {
    params: { "courseId": string; "sourceId": string };
    query: undefined;
    body: { "record": { [key: string]: unknown }; "doi"?: string | null; "isbn"?: string | null; "undated"?: boolean };
    success: { status: 200; body: { "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "createdAt": string; "updatedAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "teacher.course-literature.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "canWrite": boolean; "sources": ({ "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "createdAt": string; "updatedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.literature-seen.put": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "seenAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.source-guidance.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "canWrite": boolean; "sources": ({ "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "requirement": "recommended" | "required" | null; "createdAt": string; "updatedAt": string; "proofCount": number })[]; "proofRequests": ({ "id": string; "sourceId": string; "instruction": string; "dueAt": string; "createdAt": string; "closedAt": string | null })[]; "literatureSeenAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.source-proof-image.get": {
    params: { "documentId": string; "sourceId": string; "proofId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: Blob; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.source-proof-request.delete": {
    params: { "documentId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.source-proof-request.put": {
    params: { "documentId": string; "sourceId": string };
    query: undefined;
    body: { "instruction": string; "dueAt": string };
    success: { status: 200; body: { "id": string; "sourceId": string; "instruction": string; "dueAt": string; "createdAt": string; "closedAt": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "teacher.source-proofs.get": {
    params: { "documentId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "proofs": ({ "id": string; "page": string; "note": string | null; "imagePath": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.source-recommendation.delete": {
    params: { "documentId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.source-recommendation.put": {
    params: { "documentId": string; "sourceId": string };
    query: undefined;
    body: { "record": { [key: string]: unknown }; "doi"?: string | null; "isbn"?: string | null; "undated"?: boolean; "requirement": "recommended" | "required" };
    success: { status: 200; body: { "id": string; "record": { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "book"; "place": string; "publisher": string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "article"; "journal": string; "volume"?: string; "issue"?: string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "chapter"; "editors": ({ "kind": "person"; "family": string; "given": string })[]; "bookTitle": string; "place": string; "publisher": string; "pages"?: string } | { "id": string; "authors": ({ "kind": "person"; "family": string; "given": string } | { "kind": "organization"; "name": string; "acronym"?: string })[]; "year": number; "title": string; "type": "web"; "url": string; "accessed": string }; "doi": string | null; "isbn": string | null; "undated": boolean; "requirement": "recommended" | "required" | null; "createdAt": string; "updatedAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.return-for-revision.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "comment": string; "revisionDueAt"?: string };
    success: { status: 200; body: { "id": string; "state": "returned_for_revision"; "round": number; "comment": string; "revisionDueAt": string | null; "returnedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "forbidden" | "conflict" | "invalid_json" | "unsupported_media_type" | "invalid_input" | "unavailable";
  };
  "institution.milestone-template.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "current": { "version": number; "effectiveFrom": string; "requireFinalStageApproval": boolean; "milestones": ({ "title": string; "relativeDue"?: number; "submits": "topic_text" | "current_version" })[] } | null; "versions": ({ "version": number; "effectiveFrom": string; "requireFinalStageApproval": boolean; "milestones": ({ "title": string; "relativeDue"?: number; "submits": "topic_text" | "current_version" })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.milestone-template.put": {
    params: undefined;
    query: undefined;
    body: { "expectedVersion": number; "requireFinalStageApproval": boolean; "milestones": ({ "title": string; "relativeDue"?: number; "submits": "topic_text" | "current_version" })[] };
    success: { status: 200; body: { "version": number; "effectiveFrom": string; "requireFinalStageApproval": boolean; "milestones": ({ "title": string; "relativeDue"?: number; "submits": "topic_text" | "current_version" })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "conflict" | "unavailable";
  };
  "notifications.returned-for-revision.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "targetId": string; "documentId": string; "comment": string; "revisionDueAt": string | null; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "teacher.input-rhythm.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean; "source"?: "assignment" | "course" | "default"; "changedBy": { "role": "teacher" | "mentor"; "name": string | null } | null; "changedAt": string | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.input-rhythm.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "enabled": boolean };
    success: { status: 200; body: { "enabled": boolean; "source"?: "assignment" | "course" | "default"; "changedBy": { "role": "teacher" | "mentor"; "name": string | null } | null; "changedAt": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.assistant-match.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "findings": ({ "segmentRef": string; "conversationId": string; "messageId": string; "runWords": number; "recordedAt": string; "attachedAt": string; "explanation"?: { "text": string; "writtenAt": string } | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.assistant-match.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "segmentRef": string; "text": string };
    success: { status: 200; body: { "matches": ({ "messageId": string; "conversationId": string; "runWords": number })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.input-rhythm-setting.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean; "source"?: "assignment" | "course" | "default"; "changedBy": { "role": "teacher" | "mentor"; "name": string | null } | null; "changedAt": string | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.input-rhythm.delete": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "deleted": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "work.input-rhythm.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "bursts": ({ "id": string; "gapsMs": (number)[]; "recordedAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.input-rhythm.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "gapsMs": (number)[] };
    success: { status: 200; body: { "recorded": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.milestone-plan.add.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "title": string; "dueAt"?: string; "submits": "topic_text" | "current_version" };
    success: { status: 201; body: { "milestones": ({ "id": string; "position": number; "title": string; "dueAt": string | null; "submits": "topic_text" | "current_version" })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.milestone-plan.apply-template.post": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "milestones": ({ "id": string; "position": number; "title": string; "dueAt": string | null; "submits": "topic_text" | "current_version" })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "forbidden" | "conflict";
  };
  "work.milestone-plan.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "milestones": ({ "id": string; "position": number; "title": string; "dueAt": string | null; "submits": "topic_text" | "current_version" })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.restore.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "fromRevision": number };
    success: { status: 200; body: { "outcome": "recorded" | "already_recorded"; "revision": number } | { "outcome": "no_matching_revision" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "submission.submit-second.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string; "revision": number };
    success: { status: 200; body: { "status": "submitted"; "receipt": { "payload": { "receiptSchema": "ductus-submission-receipt-v2"; "submissionId": string; "evidenceDomainId": string; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "evidencePackageId": string; "revision": number; "artifactSha256": string; "evidenceHeadSegmentHash": string; "evidenceRecord": "continuous" | "with_gaps"; "requestedAt": string; "dueAt": string; "afterDeadline": boolean; "signedAt": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } }; headers: {  } };
    errorCode: "forbidden" | "upgrade_required" | "unsupported_media_type" | "unauthenticated" | "too_large" | "timeout" | "bad_request" | "invalid" | "not_found" | "blocked" | "stale_revision" | "already_requested" | "not_acknowledged" | "not_open" | "unavailable" | "declaration_required";
  };
  "work.comments.publish-selected.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "draftIds": (string)[] };
    success: { status: 200; body: { "published": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "work.interview-notes.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "fileName": string; "mediaType": "text/plain" | "application/pdf"; "contentBase64": string };
    success: { status: 201; body: { "id": string; "fileName": string; "mediaType": "text/plain" | "application/pdf"; "byteSize": number; "sha256": string; "createdAt": string }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unsupported_media_type" | "invalid_input" | "conflict";
  };
  "teacher.course-input-rhythm.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean; "source"?: "assignment" | "course" | "default"; "changedBy": { "role": "teacher" | "mentor"; "name": string | null } | null; "changedAt": string | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.course-input-rhythm.put": {
    params: { "courseId": string };
    query: undefined;
    body: { "enabled": boolean };
    success: { status: 200; body: { "enabled": boolean; "source"?: "assignment" | "course" | "default"; "changedBy": { "role": "teacher" | "mentor"; "name": string | null } | null; "changedAt": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "teacher.input-rhythm.delete": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean; "source"?: "assignment" | "course" | "default"; "changedBy": { "role": "teacher" | "mentor"; "name": string | null } | null; "changedAt": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.declaration-required.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "required": boolean; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.declaration-required.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "required": boolean };
    success: { status: 200; body: { "required": boolean; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.assistant-match-explanation.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "segmentRef": string; "messageId": string; "text": string };
    success: { status: 201; body: { "text": string; "writtenAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "profile.self-note-key.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "key": { "v": 1; "keyId": string; "kdf": { "alg": "PBKDF2-SHA-256"; "iterations": number }; "phrase": { "salt": string; "iv": string; "ct": string }; "recovery": { "salt": string; "iv": string; "ct": string }; "version": number; "updatedAt": string } | null }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "profile.self-note-key.put": {
    params: undefined;
    query: undefined;
    body: { "v": 1; "keyId": string; "kdf": { "alg": "PBKDF2-SHA-256"; "iterations": number }; "phrase": { "salt": string; "iv": string; "ct": string }; "recovery": { "salt": string; "iv": string; "ct": string }; "ifVersion": number | null };
    success: { status: 200; body: { "key": { "v": 1; "keyId": string; "kdf": { "alg": "PBKDF2-SHA-256"; "iterations": number }; "phrase": { "salt": string; "iv": string; "ct": string }; "recovery": { "salt": string; "iv": string; "ct": string }; "version": number; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict" | "unavailable";
  };
  "profile.self-note-key-checked.delete": {
    params: { "keyId": string };
    query: { "ifVersion"?: string };
    body: undefined;
    success: { status: 200; body: { "key": { "v": 1; "keyId": string; "kdf": { "alg": "PBKDF2-SHA-256"; "iterations": number }; "phrase": { "salt": string; "iv": string; "ct": string }; "recovery": { "salt": string; "iv": string; "ct": string }; "version": number; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "conflict" | "unavailable";
  };
  "work.sealed-self-note.delete": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "note": { "sealed": { "v": 1; "keyId": string; "iv": string; "ct": string }; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "work.sealed-self-note.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "note": { "sealed": { "v": 1; "keyId": string; "iv": string; "ct": string }; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.sealed-self-note.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "sealed": { "v": 1; "keyId": string; "iv": string; "ct": string } };
    success: { status: 200; body: { "note": { "sealed": { "v": 1; "keyId": string; "iv": string; "ct": string }; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "work.consultation-slot-close.post": {
    params: { "documentId": string; "slotId": string };
    query: undefined;
    body: { "action": "withdraw" | "decline" | "cancel"; "reason"?: string };
    success: { status: 200; body: { "id": string; "startsAt": string; "proposedAt": string; "state": "requested" | "countered" | "confirmed" | "withdrawn" | "declined" | "cancelled"; "topic": string | null; "closing": { "by": "student" | "teacher"; "reason": string | null; "at": string } | null; "preparation": { "text": string; "changedParagraphs": number; "resolvedComments": number } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "work.consultation-slot-details.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "slots": ({ "id": string; "startsAt": string; "proposedAt": string; "state": "requested" | "countered" | "confirmed" | "withdrawn" | "declined" | "cancelled"; "topic": string | null; "closing": { "by": "student" | "teacher"; "reason": string | null; "at": string } | null; "preparation": { "text": string; "changedParagraphs": number; "resolvedComments": number } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "institution.admin-actions.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "at": string; "actorRole": "institution_admin" | "registry_clerk" | "operator"; "action": "role_confirmed" | "role_revoked" | "rule_published" | "threshold_changed" | "hold_placed" | "hold_released" | "export_requested" | "export_approved"; "subjectRole": "teacher" | "institution_admin" | "network_engineer" | "registry_clerk" | null; "outcome": "completed"; "actorName"?: string | null })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.assistant-setting.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "assistant": boolean; "transcription": boolean; "tools": boolean; "settingVersion": number | null; "changeable": false }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.roster-import-confirm.post": {
    params: { "importId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "enrolled": number; "alreadyEnrolled": number; "skipped": number; "alreadyConfirmed": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "not_found" | "unavailable" | "import_expired";
  };
  "institution.roster-imports.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "source": "merlin" | "isvu"; "csv": string };
    success: { status: 200; body: { "importId": string; "source": "merlin" | "isvu"; "expiresAt": string; "counts": { "new": number; "alreadyEnrolled": number; "unsuitable": number }; "rows": ({ "line": number; "identifier": string; "givenName": string; "familyName": string; "status": "new"; "reason": null } | { "line": number; "identifier": string; "givenName": string; "familyName": string; "status": "already_enrolled"; "reason": null } | { "line": number; "identifier": string; "givenName": string; "familyName": string; "status": "unsuitable"; "reason": "invalid_identifier" | "missing_name" | "duplicate" | "unknown_account" | "ineligible_account" | "name_mismatch" | "removed" | "course_teacher" })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "not_found" | "unavailable" | "roster_columns_missing" | "roster_too_many_rows" | "roster_malformed";
  };
  "institution.thesis-forms.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "forms": ({ "code": string; "version": number; "title": string; "workTypes": ("bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis")[]; "active": boolean; "publishedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "unavailable";
  };
  "institution.thesis-forms.post": {
    params: undefined;
    query: undefined;
    body: { "code": string; "title": string; "workTypes": ("bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis")[]; "active": boolean };
    success: { status: 201; body: { "code": string; "version": number; "title": string; "workTypes": ("bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis")[]; "active": boolean; "publishedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "institution.thesis-settings.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "mentorConsentRequired": boolean; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "institution.thesis-settings.put": {
    params: undefined;
    query: undefined;
    body: { "mentorConsentRequired": boolean };
    success: { status: 200; body: { "mentorConsentRequired": boolean; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "invalid_json" | "forbidden" | "unsupported_media_type" | "invalid_input";
  };
  "mentorship.open.post": {
    params: undefined;
    query: undefined;
    body: { "studentId": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "topic"?: string };
    success: { status: 201; body: { "mentorshipId": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "mentorship.overview.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "students": ({ "mentorshipId": string; "assignmentId": string; "documentId": string | null; "givenName": string | null; "familyName": string | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "title": string; "stage": { "milestoneId": string; "title": string; "position": number; "state": "not_submitted" | "submitted" | "revision_requested" } | null; "stageCount": number; "waitingOn": "mentor" | "student" | "none"; "nextDeadlineAt": string | null; "daysToNextDeadline": number | null; "newMessages": number })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "mentorship.student-mentorships.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "mentorships": ({ "mentorshipId": string; "assignmentId": string | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "topic": string | null; "mentorId": string; "mentorName": { "givenName": string; "familyName": string } | null; "startedAt": string; "openedBy": "teacher" | "request" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "notifications.mentorship-opened.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "targetId": string; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "topic": string | null; "mentorName": { "givenName": string; "familyName": string } | null; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "ops.events.get": {
    params: undefined;
    query: { "from": string; "to": string; "after"?: string };
    body: undefined;
    success: { status: 200; body: { "events": ({ "seq": number; "at": string; "kind": string; "requestId": string | null; "accountKind": string | null; "fields": { [key: string]: string | number | boolean | null } })[]; "next": null } | { "events": ({ "seq": number; "at": string; "kind": string; "requestId": string | null; "accountKind": string | null; "fields": { [key: string]: string | number | boolean | null } })[]; "next": number }; headers: {  } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "profile.self-note-key.delete": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "key": { "v": 1; "keyId": string; "kdf": { "alg": "PBKDF2-SHA-256"; "iterations": number }; "phrase": { "salt": string; "iv": string; "ct": string }; "recovery": { "salt": string; "iv": string; "ct": string }; "version": number; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable";
  };
  "support.problem-report-status.post": {
    params: { "reference": string };
    query: undefined;
    body: { "status": "received" | "resolved" };
    success: { status: 200; body: { "reference": string; "status": "received" | "resolved"; "statusChangedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "unavailable";
  };
  "support.problem-reports.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "reports": ({ "reference": string; "category": "technical" | "account" | "course"; "routedTo": "network_engineer" | "course_teacher" | "institution_admin"; "courseId": string | null; "description": string; "route": string | null; "appVersion": string; "browser": { "family": "chromium" | "firefox" | "safari" | "other"; "major": number | null }; "syncState": "EDITING" | "SAVING_LOCAL" | "LOCAL_DURABLE" | "SYNCING" | "SYNCED" | "CONFLICT" | "ERROR" | "RECOVERY_REQUIRED" | null; "createdAt": string; "status": "received" | "resolved"; "statusChangedAt": string | null; "statusChangedByRole": "network_engineer" | "course_teacher" | "institution_admin" | null; "statusChangedByMe": boolean })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "teacher.declaration-question.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "question": string | null; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.declaration-question.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "question": string | null };
    success: { status: 200; body: { "question": string | null; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.consultation-slot-requests.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "startsAt": string; "topic"?: string; "preparation"?: { "text": string; "changedParagraphs": number; "resolvedComments": number } };
    success: { status: 201; body: { "id": string; "startsAt": string; "proposedAt": string; "state": "requested" | "countered" | "confirmed" | "withdrawn" | "declined" | "cancelled"; "topic": string | null; "closing": { "by": "student" | "teacher"; "reason": string | null; "at": string } | null; "preparation": { "text": string; "changedParagraphs": number; "resolvedComments": number } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.consultation-task-mark.post": {
    params: { "documentId": string; "taskId": string };
    query: undefined;
    body: { "done": boolean };
    success: { status: 200; body: { "id": string; "recordId": string; "position": number; "text": string; "done": boolean; "markedAt": string | null; "createdAt": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.consultation-tasks.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "tasks": ({ "id": string; "recordId": string; "position": number; "text": string; "done": boolean; "markedAt": string | null; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.consultation-tasks.post": {
    params: { "documentId": string; "recordId": string };
    query: undefined;
    body: { "text": string };
    success: { status: 201; body: { "id": string; "recordId": string; "position": number; "text": string; "done": boolean; "markedAt": string | null; "createdAt": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "work.mentor-consent.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" | "given" | "withdrawn"; "changedBy": string | null; "changedAt": string | null; "comment": string | null; "requiredForSubmission": boolean; "history": ({ "given": boolean; "changedBy": string; "changedAt": string; "comment": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.mentor-consent.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "given": boolean; "comment"?: string };
    success: { status: 200; body: { "state": "none" | "given" | "withdrawn"; "changedBy": string | null; "changedAt": string | null; "comment": string | null; "requiredForSubmission": boolean; "history": ({ "given": boolean; "changedBy": string; "changedAt": string; "comment": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.origin-segments.get": {
    params: { "documentId": string };
    query: { "revision"?: string };
    body: undefined;
    success: { status: 200; body: { "revision": number | null; "segments": ({ "blockId": string; "start": number; "end": number; "kind": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown"; "segmentRef": string | null; "unknownInput"?: true })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "work.reading-place.delete": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "note": { "text": string; "place": { "nodeId": string; "offset": number } | null; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "work.reading-place.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "place": { "nodeId": string; "offset": number } };
    success: { status: 200; body: { "note": { "text": string; "place": { "nodeId": string; "offset": number } | null; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.seen-by-student.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "items": ({ "kind": "comment" | "revision_request" | "milestone_revision" | "message"; "id": string; "firstSeenAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.seen.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "items": ({ "kind": "comment" | "revision_request" | "milestone_revision" | "message"; "id": string })[] };
    success: { status: 200; body: { "items": ({ "kind": "comment" | "revision_request" | "milestone_revision" | "message"; "id": string; "firstSeenAt": string })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.self-note.delete": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "note": { "text": string; "place": { "nodeId": string; "offset": number } | null; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "work.self-note.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "note": { "text": string; "place": { "nodeId": string; "offset": number } | null; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.self-note.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "text": string; "place"?: { "nodeId": string; "offset": number } | null };
    success: { status: 200; body: { "note": { "text": string; "place": { "nodeId": string; "offset": number } | null; "updatedAt": string } | null; "readingPlace": { "place": { "nodeId": string; "offset": number }; "updatedAt": string } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.thesis-form.put": {
    params: { "documentId": string; "code": string };
    query: undefined;
    body: { "state": "not_submitted" | "submitted" | "accepted" };
    success: { status: 200; body: { "code": string; "version": number; "title": string; "state": "not_submitted" | "submitted" | "accepted"; "stateFormVersion": number | null; "changedAt": string | null; "changedBy": string | null; "changedByPart": "student" | "mentor" | "faculty" | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.thesis-forms.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "forms": ({ "code": string; "version": number; "title": string; "state": "not_submitted" | "submitted" | "accepted"; "stateFormVersion": number | null; "changedAt": string | null; "changedBy": string | null; "changedByPart": "student" | "mentor" | "faculty" | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.thesis-stage.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "stage": "none" | "submitted_to_office" | "defense_scheduled" | "defended"; "defenseAt": string | null; "changedBy": string | null; "changedAt": string | null; "changedByPart": "mentor" | "faculty" | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.thesis-stage.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "stage": "none" | "submitted_to_office" | "defense_scheduled" | "defended"; "defenseAt"?: string };
    success: { status: 200; body: { "stage": "none" | "submitted_to_office" | "defense_scheduled" | "defended"; "defenseAt": string | null; "changedBy": string | null; "changedAt": string | null; "changedByPart": "mentor" | "faculty" | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "unsupported_media_type" | "invalid_input";
  };
  "student.assignment-submissions.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignments": ({ "assignmentId": string; "submittedAt": string; "afterDeadline": boolean } | { "assignmentId": string; "submittedAt": null; "afterDeadline": null })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "student.assistant-conversations.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignmentId": string; "conversations": ({ "conversationId": string; "purposeKey": string; "createdAt": string; "requestCount": number; "lastActivityAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.origin-segments.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "revision": number; "segments": ({ "blockId": string; "start": number; "end": number; "kind": "typed" | "assistant_inserted" | "assistant_match" | "imported_file" | "pasted_known" | "pasted_unknown"; "segmentRef"?: string; "unknownInput"?: true; "changeId"?: string })[] };
    success: { status: 201; body: { "revision": number; "recorded": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "practice.entries.get": {
    params: { "placementId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "entries": ({ "entryId": string; "date": string; "hours": 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6.5 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12; "text": string; "correctsEntryId": string | null; "createdAt": string })[]; "signoffs": ({ "signoffId": string; "throughDate": string; "entryCount": number; "entriesSha256": string; "comment": string | null; "signedAt": string; "mentor": { "id": string; "givenName": string; "familyName": string } })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "practice.entries.post": {
    params: { "placementId": string };
    query: undefined;
    body: { "date": string; "hours": 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 | 4.5 | 5 | 5.5 | 6 | 6.5 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10 | 10.5 | 11 | 11.5 | 12; "text": string; "correctsEntryId"?: string };
    success: { status: 201; body: { "entryId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "placement_closed" | "conflict";
  };
  "practice.placements.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "placements": ({ "placementId": string; "mentorshipId": string; "organisationName": string; "startsOn": string; "endsOn": string; "entryCount": number; "signedThrough": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "unavailable";
  };
  "practice.placements.post": {
    params: undefined;
    query: undefined;
    body: { "mentorshipId": string; "organisationName": string; "startsOn": string; "endsOn": string };
    success: { status: 201; body: { "placementId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "practice.signoffs.get": {
    params: { "placementId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "signoffs": ({ "signoffId": string; "throughDate": string; "entryCount": number; "entriesSha256": string; "comment": string | null; "signedAt": string; "mentor": { "id": string; "givenName": string; "familyName": string } })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "practice.signoffs.post": {
    params: { "placementId": string };
    query: undefined;
    body: { "throughDate": string; "comment"?: string };
    success: { status: 201; body: { "signoffId": string; "entryCount": number; "entriesSha256": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "nothing_to_sign";
  };
  "institution.assignment-team-setting.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "enabled": boolean; "minSize": number; "maxSize": number; "formation": "student_choice" | "teacher_assigned" };
    success: { status: 200; body: { "enabled": boolean; "minSize": number; "maxSize": number; "formation": "student_choice" | "teacher_assigned" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "institution.assignment-team-setting.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean; "minSize": number; "maxSize": number; "formation": "student_choice" | "teacher_assigned" }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.work-team.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "disabled" } | { "state": "none"; "formation": "student_choice" | "teacher_assigned"; "openTeams": ({ "teamId": string; "memberCount": number })[] } | { "state": "member"; "team": { "teamId": string; "members": ({ "givenName": string; "familyName": string })[] } }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.work-team.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "action": "create" } | { "action": "join"; "teamId": string } | { "action": "leave" };
    success: { status: 200; body: { "state": "disabled" } | { "state": "none"; "formation": "student_choice" | "teacher_assigned"; "openTeams": ({ "teamId": string; "memberCount": number })[] } | { "state": "member"; "team": { "teamId": string; "members": ({ "givenName": string; "familyName": string })[] } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "teacher.work-teams.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "teams": ({ "teamId": string; "members": ({ "studentId": string; "givenName": string; "familyName": string; "workState": "not_started" | "in_progress" | "submitted" })[] })[]; "unassigned": ({ "studentId": string; "givenName": string; "familyName": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.work-teams.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 201; body: { "teamId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "conflict";
  };
  "teacher.work-team-member.post": {
    params: { "assignmentId": string; "teamId": string };
    query: undefined;
    body: { "studentId": string; "action": "add" | "remove" };
    success: { status: 200; body: { "updated": true }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "student.work-team-contribution.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "disabled" } | { "state": "none" } | { "state": "pending" } | { "state": "failed" } | { "state": "ready"; "members": ({ "givenName": string; "familyName": string; "categories": ({ "category": "written" | "ai_transferred" | "pasted" | "imported" | "unattributed"; "codePoints": number })[]; "totalCodePoints": number })[]; "notice": "not_authorship_evidence" }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.work-team-contribution.get": {
    params: { "assignmentId": string; "teamId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "disabled" } | { "state": "none" } | { "state": "pending" } | { "state": "failed" } | { "state": "ready"; "members": ({ "givenName": string; "familyName": string; "categories": ({ "category": "written" | "ai_transferred" | "pasted" | "imported" | "unattributed"; "codePoints": number })[]; "totalCodePoints": number })[]; "notice": "not_authorship_evidence" }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.assignment-format-rules.get": {
    params: { "assignmentId": string };
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "wordMin": number | null; "wordMax": number | null; "minSources": number; "requiredSections": (string)[]; "citationStyle": "fpzg"; "font": string | null; "size": number | null; "spacing": number | null; "facultyRules"?: { "profileId": string; "packageVersion": string; "citationStyle": string | null; "rules": ({ "ruleId": string; "label": string; "category": string; "value": unknown; "status": "verified" | "unverified" })[] } }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "student.assignment-rubric.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "version": number; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.assignment-template.get": {
    params: { "assignmentId": string };
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "version": number; "titlePage": ("title" | "author" | "mentor" | "course" | "date")[]; "sections": ({ "title": string; "hint": string })[]; "citationStyle": "fpzg" }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "teacher.assignment-rubric.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "version": number; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-rubric.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "expectedVersion": number; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] };
    success: { status: 200; body: { "version": number; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict" | "unavailable";
  };
  "teacher.assignment-template.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "useInstitutionTemplate": boolean };
    success: { status: 200; body: { "useInstitutionTemplate": boolean; "version": number | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "not_found" | "conflict" | "invalid_input" | "unavailable";
  };
  "teacher.work-rubric-mark.put": {
    params: { "documentId": string; "criterionId": string };
    query: undefined;
    body: { "level": 0 | 1 | 2 | null; "note": string | null };
    success: { status: 200; body: { "criterionId": string; "level": 0 | 1 | 2 | null; "note": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.work-rubric.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "rubricVersion": number; "marks": ({ "criterionId": string; "level": 0 | 1 | 2 | null; "note": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "institution.work-template.get": {
    params: { "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis" };
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "current": { "version": number; "effectiveFrom": string; "titlePage": ("title" | "author" | "mentor" | "course" | "date")[]; "sections": ({ "title": string; "hint": string })[]; "citationStyle": "fpzg" } | null; "versions": ({ "version": number; "effectiveFrom": string; "titlePage": ("title" | "author" | "mentor" | "course" | "date")[]; "sections": ({ "title": string; "hint": string })[]; "citationStyle": "fpzg" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.work-template.put": {
    params: { "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis" };
    query: undefined;
    body: { "expectedVersion": number; "titlePage": ("title" | "author" | "mentor" | "course" | "date")[]; "sections": ({ "title": string; "hint": string })[]; "citationStyle": "fpzg" };
    success: { status: 200; body: { "version": number; "effectiveFrom": string; "titlePage": ("title" | "author" | "mentor" | "course" | "date")[]; "sections": ({ "title": string; "hint": string })[]; "citationStyle": "fpzg" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "conflict" | "unavailable";
  };
  "student.mentored-assignments.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignments": ({ "id": string; "mentorshipId": string; "title": string; "dueAt": string; "noticeFirst": boolean; "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "mentor": { "id": string; "givenName": string; "familyName": string } | null; "extendedDueAt": string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "analysis.catalogue.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "limits": { "maxRows": 500; "maxColumns": 12; "maxCellLength": 64; "maxBodyBytes": 131072 }; "analyses": ({ "id": "descriptive" | "frequencies" | "correlation"; "version": string; "variables": { "kind": "numeric" | "any"; "min": number; "max": number } })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "analysis.runs.post": {
    params: undefined;
    query: undefined;
    body: { "analysisId": "descriptive" | "frequencies" | "correlation"; "analysisVersion": string; "variables": (string)[]; "columns": ({ "name": string; "kind": "numeric" | "category" })[]; "rows": ((number | string | null)[])[] };
    success: { status: 200; body: { "analysisId": "descriptive" | "frequencies" | "correlation"; "analysisVersion": string; "datasetSha256": string; "resultSha256": string; "rowCount": number; "result": { "kind": "descriptive"; "columns": ({ "name": string; "n": number; "missing": number; "mean": number | null; "sd": number | null; "median": number | null; "min": number | null; "q1": number | null; "q3": number | null; "max": number | null })[] } | { "kind": "frequencies"; "columns": ({ "name": string; "n": number; "missing": number; "values": ({ "value": string; "count": number; "share": number })[]; "otherCount": number })[] } | { "kind": "correlation"; "pairs": ({ "a": string; "b": string; "n": number; "r": number | null })[] } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unknown_analysis_version" | "unavailable";
  };
  "institution.assignment-late-submission.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "lateSubmissionAllowed": boolean };
    success: { status: 200; body: { "lateSubmissionAllowed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "institution.student-data-export-students.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "exports": ({ "exportId": string; "studentId": string; "state": "requested" | "approved" | "ready" | "downloaded" | "expired" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "peer-review.allocate.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 201; body: { "allocated": number }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "too_few_submissions" | "already_allocated";
  };
  "peer-review.review-withdrawal.post": {
    params: { "assignmentId": string; "reviewId": string };
    query: undefined;
    body: { "reason": string };
    success: { status: 201; body: { "reviewId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "peer-review.round.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "round": { "roundId": string; "opensAt": string; "dueAt": string; "reviewsPerStudent": 1 | 2 | 3; "rubrics": ({ "key": string; "label": string })[]; "allocatedAt": string | null } | null; "state": "none" | "not_allocated" | "allocated" | "open" | "closed"; "submittedWorks": number; "minSubmissions": number }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "peer-review.round.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "opensAt": string; "dueAt": string; "reviewsPerStudent": 1 | 2 | 3; "rubrics": ({ "key": string; "label": string })[] };
    success: { status: 200; body: { "round": { "roundId": string; "opensAt": string; "dueAt": string; "reviewsPerStudent": 1 | 2 | 3; "rubrics": ({ "key": string; "label": string })[]; "allocatedAt": string | null } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "already_allocated";
  };
  "peer-review.teacher-overview.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "allocations": ({ "reviewId": string | null; "reviewer": { "id": string; "givenName": string; "familyName": string }; "author": { "id": string; "givenName": string; "familyName": string }; "state": "pending" | "submitted" | "withdrawn" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.assignment-late-submission.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "lateSubmissionAllowed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.late-exceptions.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "exceptions": ({ "id": string; "kind": "exception"; "untilAt": string; "reasonId": "justified" | "technical" | "agreement"; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.peer-review-tasks.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "disabled" | "none" | "open" | "closed"; "tasks": ({ "taskId": string; "state": "pending" | "submitted"; "dueAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.peer-review-work.get": {
    params: { "taskId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "rubrics": ({ "key": string; "label": string })[]; "document": { "blocks": ({ "kind": "paragraph" | "heading" | "quote" | "list_item"; "text": string })[] } }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.peer-review.post": {
    params: { "taskId": string };
    query: undefined;
    body: { "byRubric": ({ "key": string; "text": string })[]; "general"?: string };
    success: { status: 201; body: { "reviewId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "closed" | "already_reviewed";
  };
  "student.peer-reviews-received.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "reviews": ({ "reviewId": string; "byRubric": ({ "key": string; "label": string; "text": string })[]; "general": string | null; "submittedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-follow-up.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "students": ({ "studentId": string; "noticeReadAt": string | null; "noticeAcknowledgedAt": string; "noticeVersionNo": number; "revisionState": "open" | "responded" | "closed" | "withdrawn"; "revisionChangedAt": string; "openRevisionCount": number } | { "studentId": string; "noticeReadAt": string | null; "noticeAcknowledgedAt": string; "noticeVersionNo": number; "revisionState": null; "revisionChangedAt": null; "openRevisionCount": number } | { "studentId": string; "noticeReadAt": string | null; "noticeAcknowledgedAt": null; "noticeVersionNo": null; "revisionState": "open" | "responded" | "closed" | "withdrawn"; "revisionChangedAt": string; "openRevisionCount": number } | { "studentId": string; "noticeReadAt": string | null; "noticeAcknowledgedAt": null; "noticeVersionNo": null; "revisionState": null; "revisionChangedAt": null; "openRevisionCount": number })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.comment-bank-entry.put": {
    params: { "entryId": string };
    query: undefined;
    body: { "text": string; "kind": "must" | "sugg" | "q" | "praise"; "label"?: string | null };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.late-exception.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "studentId": string; "untilAt": string; "reasonId": "justified" | "technical" | "agreement" };
    success: { status: 201; body: { "exception": { "id": string; "studentId": string; "untilAt": string; "reasonId": "justified" | "technical" | "agreement" | null; "createdBy": string; "createdAt": string } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.late-exceptions.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "exceptions": ({ "id": string; "studentId": string; "untilAt": string; "reasonId": "justified" | "technical" | "agreement" | null; "createdBy": string; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-code-tests.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "revisionNo": number; "language": "javascript"; "tests": ({ "id": string; "title": string; "input": unknown; "expected": unknown })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-code-tests.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "language": "javascript"; "tests": ({ "id": string; "title": string; "input": unknown; "expected": unknown })[] };
    success: { status: 200; body: { "revisionNo": number; "language": "javascript"; "tests": ({ "id": string; "title": string; "input": unknown; "expected": unknown })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "invalid_code_tests" | "unavailable";
  };
  "student.assignment-code-tests.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "revisionNo": number; "language": "javascript"; "tests": ({ "id": string; "title": string; "input": unknown; "expected": unknown })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.thesis-topic.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" | "proposed" | "approved" | "returned"; "current": { "version": number; "title": string; "summary": string; "proposedAt": string } | null; "decision": { "version": number; "decision": "approved" | "returned"; "comment": string | null; "decidedAt": string; "decidedByPart": "mentor" } | null; "history": ({ "version": number; "title": string; "summary": string; "proposedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.thesis-topic.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "title": string; "summary"?: string };
    success: { status: 200; body: { "state": "none" | "proposed" | "approved" | "returned"; "current": { "version": number; "title": string; "summary": string; "proposedAt": string } | null; "decision": { "version": number; "decision": "approved" | "returned"; "comment": string | null; "decidedAt": string; "decidedByPart": "mentor" } | null; "history": ({ "version": number; "title": string; "summary": string; "proposedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "work.thesis-topic-decision.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "version": number; "decision": "approved" | "returned"; "comment"?: string };
    success: { status: 200; body: { "state": "none" | "proposed" | "approved" | "returned"; "current": { "version": number; "title": string; "summary": string; "proposedAt": string } | null; "decision": { "version": number; "decision": "approved" | "returned"; "comment": string | null; "decidedAt": string; "decidedByPart": "mentor" } | null; "history": ({ "version": number; "title": string; "summary": string; "proposedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "conflict" | "unsupported_media_type" | "invalid_input";
  };
  "teacher.questionnaires.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "questionnaires": ({ "id": string; "title": string; "state": "draft" | "open" | "closed"; "createdOn": string; "questionCount": number; "responseCount": number })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.questionnaires.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "title": string; "questions": ({ "kind": "single" | "multiple" | "scale" | "number" | "text"; "text": string; "options"?: (unknown)[]; "scale"?: unknown })[] };
    success: { status: 201; body: { "id": string; "courseId": string; "title": string; "state": "draft" | "open" | "closed"; "questions": ({ "id": string; "order": number; "kind": "single" | "multiple" | "scale" | "number" | "text"; "text": string; "options": ({ "code": string; "label": string })[] | null; "scale": { "min": number; "max": number } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.questionnaire.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "id": string; "courseId": string; "title": string; "state": "draft" | "open" | "closed"; "questions": ({ "id": string; "order": number; "kind": "single" | "multiple" | "scale" | "number" | "text"; "text": string; "options": ({ "code": string; "label": string })[] | null; "scale": { "min": number; "max": number } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.questionnaire.patch": {
    params: { "id": string };
    query: undefined;
    body: { "title": string; "questions": ({ "kind": "single" | "multiple" | "scale" | "number" | "text"; "text": string; "options"?: (unknown)[]; "scale"?: unknown })[] };
    success: { status: 200; body: { "id": string; "courseId": string; "title": string; "state": "draft" | "open" | "closed"; "questions": ({ "id": string; "order": number; "kind": "single" | "multiple" | "scale" | "number" | "text"; "text": string; "options": ({ "code": string; "label": string })[] | null; "scale": { "min": number; "max": number } | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable" | "conflict";
  };
  "teacher.questionnaire-state.post": {
    params: { "id": string };
    query: undefined;
    body: { "state": "open" | "closed" };
    success: { status: 200; body: { "id": string; "state": "open" | "closed" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable" | "conflict";
  };
  "student.qual-materials.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "materials": ({ "id": string; "title": string; "kind": "interview" | "note"; "createdOn": string; "charCount": number; "segmentCount": number; "locked": boolean })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "student.qual-materials.post": {
    params: undefined;
    query: undefined;
    body: { "title": string; "kind": "interview" | "note"; "text": string };
    success: { status: 201; body: { "id": string; "title": string; "kind": "interview" | "note"; "text": string; "createdOn": string; "segmentCount": number; "locked": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "unsupported_media_type" | "invalid_json" | "conflict" | "invalid_input";
  };
  "student.qual-material.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "id": string; "title": string; "kind": "interview" | "note"; "text": string; "createdOn": string; "segmentCount": number; "locked": boolean }; headers: {  } };
    errorCode: "unauthorized" | "unavailable" | "not_found";
  };
  "student.qual-material.delete": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "not_found";
  };
  "institution.teaching-team-candidates.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "candidates": ({ "id": string; "name": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.assistant-request-limit.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "version": number; "limit": number | null }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "institution.assistant-request-limit.put": {
    params: undefined;
    query: undefined;
    body: { "expectedVersion": number; "limit": number | null };
    success: { status: 200; body: { "version": number; "limit": number | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "conflict" | "unavailable";
  };
  "institution.thesis-overview.get": {
    params: undefined;
    query: { "stage"?: "none" | "submitted_to_office" | "defense_scheduled" | "defended"; "limit"?: string; "after"?: string };
    body: undefined;
    success: { status: 200; body: { "works": ({ "documentId": string | null; "workType": "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "mentorName": { "givenName": string; "familyName": string } | null; "studentName": { "givenName": string; "familyName": string } | null; "stage": "none" | "submitted_to_office" | "defense_scheduled" | "defended"; "defenseAt": string | null; "topicState": "none" | "proposed" | "approved" | "returned"; "committeeSize": number })[]; "next": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "student.assignment-assistant-requests.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "limit": number | null; "used": number }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.assignment-assistant.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assistantEnabled": boolean }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.qual-code.delete": {
    params: { "id": string };
    query: { "confirm"?: "true" };
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "not_found" | "invalid_input" | "conflict";
  };
  "student.qual-code.patch": {
    params: { "id": string };
    query: undefined;
    body: { "name"?: string; "description"?: string; "order"?: number };
    success: { status: 200; body: { "id": string; "name": string; "description": string; "order": number }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "student.qual-codes.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "codes": ({ "id": string; "name": string; "description": string; "order": number })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "unavailable";
  };
  "student.qual-codes.post": {
    params: undefined;
    query: undefined;
    body: { "name": string; "description"?: string };
    success: { status: 201; body: { "id": string; "name": string; "description": string; "order": number }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict";
  };
  "student.questionnaire-responses.post": {
    params: { "id": string };
    query: undefined;
    body: { "answers": ({ "questionId": string; "value": string | number | (string)[] })[] };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "student.questionnaire.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "id": string; "courseId": string; "title": string; "participated": boolean; "questions": ({ "id": string; "order": number; "kind": "single" | "multiple" | "scale" | "number" | "text"; "text": string; "options": ({ "code": string; "label": string })[] | null; "scale": { "min": number; "max": number } | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.questionnaires.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "questionnaires": ({ "id": string; "courseId": string; "title": string; "participated": boolean })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "teacher.course-assistant.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.course-assistant.put": {
    params: { "courseId": string };
    query: undefined;
    body: { "enabled": boolean };
    success: { status: 200; body: { "enabled": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.questionnaire-export.get": {
    params: { "id": string };
    query: { "includeText"?: "true" | "false"; [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "schema": "questionnaire-export-v1"; "questionnaireId": string; "variables": ({ "questionId": string; "order": number; "kind": "single" | "multiple" | "scale" | "number" | "text"; "label": string; "options": ({ "code": string; "label": string })[] })[]; "rows": ({ "n": number; "values": { [key: string]: unknown } })[]; "responseCount": number; "includesText": boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.questionnaire-manual-responses.post": {
    params: { "id": string };
    query: undefined;
    body: { "answers": ({ "questionId": string; "value": string | number | (string)[] })[] };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "work.export-sheet-csv.get": {
    params: { "documentId": string };
    query: { "sheet"?: string };
    body: undefined;
    success: { status: 200; body: Blob; headers: { "content-disposition"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "work.thesis-committee.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "members": ({ "userId": string; "name": { "givenName": string; "familyName": string } | null; "role": "chair" | "member" })[]; "changedAt": string | null; "changedByPart": "faculty" | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.thesis-committee.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "members": ({ "userId": string; "role": "chair" | "member" })[] };
    success: { status: 200; body: { "members": ({ "userId": string; "name": { "givenName": string; "familyName": string } | null; "role": "chair" | "member" })[]; "changedAt": string | null; "changedByPart": "faculty" | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "invalid_json" | "forbidden" | "unsupported_media_type" | "invalid_input";
  };
  "collaboration.revision-send.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string; "message": string | null };
    success: { status: 200; body: { "round": number }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "forbidden" | "not_allowed" | "unavailable";
  };
  "student.qual-export.get": {
    params: undefined;
    query: { "materialId"?: string };
    body: undefined;
    success: { status: 200; body: { "schema": "qualitative-export-v1"; "codebook": ({ "code": string; "name": string; "description": string })[]; "segments": ({ "material": string; "code": string; "paragraph": number; "start": number; "end": number; "quote": string; "memo": string | null })[]; "counts": ({ "code": string; "material": string; "n": number })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable" | "not_found" | "invalid_input";
  };
  "student.qual-segment.delete": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "not_found";
  };
  "student.qual-segments.get": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "segments": ({ "id": string; "codeId": string; "paragraph": number; "start": number; "end": number; "quote": string; "memo": string | null; "createdOn": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable" | "not_found";
  };
  "student.qual-segments.post": {
    params: { "id": string };
    query: undefined;
    body: { "codeId": string; "anchor": { "paragraph": number; "start": number; "end": number; "quote": string }; "memo"?: string };
    success: { status: 201; body: { "id": string; "codeId": string; "paragraph": number; "start": number; "end": number; "quote": string; "memo": string | null; "createdOn": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable" | "not_found" | "unsupported_media_type" | "invalid_json" | "conflict" | "invalid_input";
  };
  "work.export-sheet-xlsx.get": {
    params: { "documentId": string };
    query: { "versionId"?: string };
    body: undefined;
    success: { status: 200; body: Blob; headers: { "x-export-sheet-sha256"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "collaboration.suggestion-accept.post": {
    params: undefined;
    query: undefined;
    body: { "suggestionId": string };
    success: { status: 200; body: { "suggestionId": string; "state": "accepted"; "baseHash": string; "text": string; "change": { "source": "teacher-suggestion"; "suggestionId": string; "nodeId": string; "start": number; "end": number; "removed": string; "inserted": string } }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable" | "forbidden" | "conflict";
  };
  "collaboration.suggestion-reject.post": {
    params: undefined;
    query: undefined;
    body: { "suggestionId": string };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable" | "forbidden" | "conflict";
  };
  "collaboration.suggestions-list.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string };
    success: { status: 200; body: { "suggestions": ({ "suggestionId": string; "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number }; "text": string; "state": "pending" | "accepted" | "rejected"; "isOwn": boolean; "baseHash": string; "createdWindow": string; "decidedWindow": string | null })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "collaboration.suggestions.post": {
    params: undefined;
    query: undefined;
    body: { "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number }; "documentId": string; "text": string };
    success: { status: 200; body: { "suggestionId": string; "baseHash": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable" | "forbidden" | "conflict";
  };
  "institution.isvu-courses.get": {
    params: undefined;
    query: { "academicYear": string };
    body: undefined;
    success: { status: 200; body: { "mode": "mock"; "courses": ({ "sourceCourseKey": string; "name": string; "academicYear": string; "enrolledCount": number })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "institution.isvu-roster-imports.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "sourceCourseKey": string };
    success: { status: 200; body: { "importId": string; "source": "isvu"; "expiresAt": string; "counts": { "new": number; "alreadyEnrolled": number; "unsuitable": number }; "rows": ({ "line": number; "identifier": string; "givenName": string; "familyName": string; "status": "new"; "reason": null } | { "line": number; "identifier": string; "givenName": string; "familyName": string; "status": "already_enrolled"; "reason": null } | { "line": number; "identifier": string; "givenName": string; "familyName": string; "status": "unsuitable"; "reason": "invalid_identifier" | "missing_name" | "duplicate" | "unknown_account" | "ineligible_account" | "name_mismatch" | "removed" | "course_teacher" })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "invalid_input" | "unsupported_media_type" | "invalid_json" | "forbidden" | "not_found" | "unavailable";
  };
  "work.export-slides.get": {
    params: { "documentId": string };
    query: { "format": "pptx" | "pdf"; "versionId"?: string };
    body: undefined;
    success: { status: 200; body: Blob; headers: { "x-export-snapshot-sha256"?: string; "content-disposition"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "client.error.post": {
    params: undefined;
    query: undefined;
    body: { "appVersion": string; "errorClass": "type_error" | "range_error" | "reference_error" | "syntax_error" | "other"; "kind": "error" | "unhandledrejection" | "render"; "page": "home" | "how_it_works" | "work" | "enroll" | "assignments" | "assignment_courses" | "assignment_works" | "teacher" | "teacher_fast_path" | "teacher_mentorships" | "institution" | "institution_courses" | "institution_users" | "institution_rules" | "other" };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "student.working-criteria.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "teachers": ({ "teacherId": string; "teacherName": { "givenName": string; "familyName": string } | null; "criteria": ({ "id": "topic" | "structure" | "sources" | "method" | "language" | "formatting"; "label": string; "assessment": 0 | 1 | 2 | null; "note": string | null })[] })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-late-submission.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "lateSubmissionAllowed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.declaration-conversation.get": {
    params: { "assignmentId": string; "studentId": string; "conversationId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "conversationId": string; "throughSeq": number; "messagesSha256": string; "messages": ({ "seq": number; "role": "student_paragraph" | "provider_response"; "content": string; "contentSha256": string; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.submission-notes.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "notes": ({ "id": string; "text": string; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.comment-drafts-second.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "text": string; "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number } | null; "kind"?: "must" | "sugg" | "q" | "praise" | null };
    success: { status: 201; body: { "threadId": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.imports.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "imports": ({ "importId": string; "importKind": "file-upload" | "cloud-version"; "fileFormat": "docx" | "pdf"; "rawByteLength": number; "fileName": string | null; "baseRevision": number; "preparedAt": string; "state": "pending" | "confirmed" | "expired"; "confirmedAt": string | null; "eventId": string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.plan.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "question": string | null; "purposes": ({ "nodeId": string; "purpose": string })[]; "terms": ({ "term": string; "definition": string; "kind": "term" | "abbreviation"; "aliases"?: (string)[] })[]; "updatedAt": string | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.plan.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "question": string | null; "purposes": ({ "nodeId": string; "purpose": string })[]; "terms": ({ "term": string; "definition": string; "kind": "term" | "abbreviation"; "aliases"?: (string)[] })[] };
    success: { status: 200; body: { "question": string | null; "purposes": ({ "nodeId": string; "purpose": string })[]; "terms": ({ "term": string; "definition": string; "kind": "term" | "abbreviation"; "aliases"?: (string)[] })[]; "updatedAt": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.revision-due.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "returned": { "round": number; "revisionDueAt": string | null; "returnedAt": string } | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.submission-confirmation-code.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "code": string | null }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.work.submitted-version.get": {
    params: { "documentId": string; "revision": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "revision": number; "document": string; "documentKind"?: "text" | "slides"; "workKind"?: "text" | "slides" | "spreadsheet" }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "notifications.messages-and-slots.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "kind": "message_posted" | "slot_requested" | "slot_proposed"; "targetId": string; "documentId": string; "slotId": string | null; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "mentorship.working-style.get": {
    params: { "teacherId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "text": string; "updatedAt": string } | { "text": null; "updatedAt": null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "mentorship.working-style.put": {
    params: undefined;
    query: undefined;
    body: { "text": string };
    success: { status: 200; body: { "text": string; "updatedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "student.accommodation.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "marked": boolean; "kinds"?: ("dictation" | "screen_reader" | "dyslexia" | "non_native_language")[]; "considerations"?: ("large_insertions" | "uniform_rhythm" | "long_pauses" | "many_revisions")[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.accommodation.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "marked": boolean };
    success: { status: 200; body: { "marked": boolean; "kinds"?: ("dictation" | "screen_reader" | "dyslexia" | "non_native_language")[]; "considerations"?: ("large_insertions" | "uniform_rhythm" | "long_pauses" | "many_revisions")[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict" | "unavailable";
  };
  "student.assignment-submission-reconstruction.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "pending" | "verified" | "mismatch" }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.declaration-conversations.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "conversations": ({ "conversationId": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added"; "throughSeq": number; "messagesSha256": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.declaration-second.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" | "draft" | "confirmed" | "stale" | "bound"; "submitted": boolean; "currentRevision": number | null; "version": number; "formText": string | null; "currentForm": { "formId": string; "formVersion": number; "formSha256": string; "text": string } | null; "draft": { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used" | null; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string })[]; "externalAttachmentIds": (string)[] }; "confirm": boolean } | null; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added" } | { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string } | null; "declarationSha256": string | null; "uploads": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string })[]; "declarationRequired"?: boolean; "teacherQuestion"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null; "mismatchExplanation"?: string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.declaration-second.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; [key: string]: unknown }; "ai": { "use": "used" | "not_used" | null; [key: string]: unknown }; "confirm": boolean; "questionAnswer"?: { "questionId": string; "text": string } | null; "mismatchExplanation"?: string | null };
    success: { status: 200; body: { "state": "none" | "draft" | "confirmed" | "stale" | "bound"; "submitted": boolean; "currentRevision": number | null; "version": number; "formText": string | null; "currentForm": { "formId": string; "formVersion": number; "formSha256": string; "text": string } | null; "draft": { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used" | null; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string })[]; "externalAttachmentIds": (string)[] }; "confirm": boolean } | null; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added" } | { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string } | null; "declarationSha256": string | null; "uploads": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string })[]; "declarationRequired"?: boolean; "teacherQuestion"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null; "mismatchExplanation"?: string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "invalid_input" | "unavailable" | "invalid_json" | "unsupported_media_type" | "invalid_attachment" | "already_submitted" | "form_outdated" | "incomplete" | "declaration_conflict" | "stale_revision" | "mandatory_attachment_missing" | "attachment_stale";
  };
  "student.declaration-third.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none" | "draft" | "confirmed" | "stale" | "bound"; "submitted": boolean; "currentRevision": number | null; "version": number; "formText": string | null; "currentForm": { "formId": string; "formVersion": number; "formSha256": string; "text": string } | null; "draft": { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used" | null; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string })[]; "externalAttachmentIds": (string)[] }; "confirm": boolean } | null; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added" } | { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string } | null; "declarationSha256": string | null; "uploads": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string })[]; "declarationRequired"?: boolean; "teacherQuestion"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null; "mismatchExplanation"?: string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.declaration-third.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; [key: string]: unknown }; "ai": { "use": "used" | "not_used" | null; [key: string]: unknown }; "confirm": boolean; "questionAnswer"?: { "questionId": string; "text": string } | null; "mismatchExplanation"?: string | null };
    success: { status: 200; body: { "state": "none" | "draft" | "confirmed" | "stale" | "bound"; "submitted": boolean; "currentRevision": number | null; "version": number; "formText": string | null; "currentForm": { "formId": string; "formVersion": number; "formSha256": string; "text": string } | null; "draft": { "baseVersion": number; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": boolean }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used" | null; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string })[]; "externalAttachmentIds": (string)[] }; "confirm": boolean } | null; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added" } | { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string } | null; "declarationSha256": string | null; "uploads": ({ "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string })[]; "declarationRequired"?: boolean; "teacherQuestion"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null; "mismatchExplanation"?: string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "invalid_input" | "unavailable" | "invalid_json" | "unsupported_media_type" | "invalid_attachment" | "already_submitted" | "form_outdated" | "incomplete" | "declaration_conflict" | "stale_revision" | "mandatory_attachment_missing" | "attachment_stale";
  };
  "teacher.declaration-second.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none"; "payload": null; "declarationSha256": null; "question"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null } | { "state": "bound"; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added" } | { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string }; "declarationSha256": string; "question"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.declaration-third.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "none"; "payload": null; "declarationSha256": null; "question"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null } | { "state": "bound"; "payload": { "declarationSchema": "ductura-declaration-v1"; "declarationId": string; "declarationVersion": number; "principalId": string; "assignmentId": string; "assignmentVersion": number; "documentId": string; "revision": number; "form": { "formId": string; "formVersion": number; "formSha256": string }; "ownWork": { "confirmed": true }; "humanHelp": { "received": boolean; "entries": ({ "kind": "language" | "structure" | "sources" | "content" | "technical" | "other"; "text": string })[] }; "ai": { "use": "used" | "not_used"; "declaredTools": ({ "toolLabel": string; "purposeText": string; "phaseText": string })[]; "recorded": ({ "aiTransferId": string; "aiTransferSha256": string })[]; "attachments": ({ "conversationId": string; "throughSeq": number; "messagesSha256": string; "reason": "transferred_deleted" | "transferred" | "pasted_known" | "student_added" } | { "externalAttachmentId": string; "format": "application/pdf" | "text/plain"; "byteLength": number; "contentSha256": string; "reason": "external_upload" })[] }; "confirmedAt": string }; "declarationSha256": string; "ai"?: { "unbound": ({ "aiTransferId": string; "aiTransferSha256": string })[] }; "question"?: { "questionId": string; "text": string } | null; "questionAnswer"?: { "questionId": string; "questionText": string; "text": string } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.student-accommodation.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "marked": boolean; "kinds"?: ("dictation" | "screen_reader" | "dyslexia" | "non_native_language")[]; "considerations"?: ("large_insertions" | "uniform_rhythm" | "long_pauses" | "many_revisions")[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.submission-confirmation-code.get": {
    params: { "assignmentId": string; "studentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "code": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable" | "not_found";
  };
  "work.ai-transfer.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "responseId": string; "text": string };
    success: { status: 201; body: { "aiTransferId": string; "aiTransferSha256": string; "record": { "transferSchema": "ductus-ai-transfer-v1"; "transferId": string; "documentId": string; "conversationId": string; "responseId": string; "providerId": string; "modelId": string; "purposeCatalogVersion": number; "purposeId": string; "phaseId": string; "textSha256": string; "transferredAt": string } }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "public.verification-code.post": {
    params: undefined;
    query: undefined;
    body: { "code": string };
    success: { status: 200; body: { "match": true; "submittedAt": string; "signedAt": string; "keyId": string } | { "match": false }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "cloud-imports.disconnect.post": {
    params: { "provider": "microsoft" | "google" };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable";
  };
  "cloud-imports.providers.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "providers": ({ "provider": "microsoft" | "google"; "enabled": boolean; "connected": boolean })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "work.cloud-imports.connect.post": {
    params: { "documentId": string; "provider": "microsoft" | "google" };
    query: undefined;
    body: { "returnPath": string };
    success: { status: 200; body: { "authorizationUrl": string; "expiresAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "import_not_allowed" | "not_found" | "cloud_import_disabled" | "unavailable";
  };
  "work.cloud-imports.versions.get": {
    params: { "documentId": string; "provider": "microsoft" | "google" };
    query: { "fileRef": string };
    body: undefined;
    success: { status: 200; body: { "provider": "microsoft" | "google"; "fileRef": string; "versions": ({ "versionId": string; "savedAt": string; "byteLength": number | null })[]; "complete": false }; headers: {  } };
    errorCode: "unauthorized" | "invalid_input" | "import_not_allowed" | "not_found" | "cloud_not_connected" | "cloud_import_disabled" | "unavailable";
  };
  "work.cloud-imports.versions.post": {
    params: { "documentId": string; "provider": "microsoft" | "google" };
    query: undefined;
    body: { "fileRef": string; "versionId": string };
    success: { status: 201; body: { "importId": string; "manifestSha256": string; "source": "import"; "evidenceKind": "imported"; "importKind": "cloud-version"; "fileFormat": "docx"; "content": { "schemaVersion": 2; "nodes": ({ "type": "paragraph"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "heading"; "id": string; "level": 1 | 2 | 3; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "bulletItem"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "quote"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] })[]; "sources": ({  })[] }; "traces": ({ "traceKind": "comment" | "deletion" | "insertion"; "count": number })[]; "rawByteLength": number; "fileName": null; "savedAt": string; "baseRevision": number; "expiresAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "invalid_document" | "import_not_allowed" | "not_found" | "cloud_not_connected" | "cloud_import_disabled" | "unavailable";
  };
  "student.practice-feedback.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "paragraph": string };
    success: { status: 200; body: { "outcome": "completed"; "requestId": string; "conversationId": string; "response": { "id": string; "text": string } } | { "outcome": "idempotency_conflict" | "budget_exceeded" | "in_progress" | "request_outcome_unknown" | "provider_failed"; "requestId": string | null; "conversationId": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "precondition_required" | "invalid_input" | "forbidden" | "not_found" | "practice_feedback_off" | "ai_disabled" | "unavailable";
  };
  "cloud-imports.callback.get": {
    params: { "provider": "microsoft" | "google" };
    query: { "code"?: string; "state"?: string; "error"?: string; [key: string]: unknown };
    body: undefined;
    success: { status: 303; body: undefined; headers: { "location"?: string } };
    errorCode: "unavailable";
  };
  "notifications.questionnaires.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "kind": "questionnaire_opened"; "targetId": string; "courseId": string; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "profile.isvu-sync.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "syncedAt": string | null; "unrecognized": boolean }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "profile.upcoming-deadlines.get": {
    params: undefined;
    query: { "limit"?: string };
    body: undefined;
    success: { status: 200; body: { "items": ({ "kind": "submission"; "assignmentId": string; "courseId": string | null; "courseName": string | null; "title": string; "dueAt": string; "extended": boolean } | { "kind": "review"; "assignmentId": string; "courseId": string | null; "courseName": string | null; "title": string; "dueAt": string; "pendingCount": number })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "teacher.assignment-milestones.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "milestones": ({ "id": string; "title": string; "description": string; "dueAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-milestones.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "milestones": ({ "id"?: string; "title": string; "description"?: string; "dueAt": string })[] };
    success: { status: 200; body: { "milestones": ({ "id": string; "title": string; "description": string; "dueAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict" | "unavailable";
  };
  "teacher.course-assignments-copy.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "requestKey": string; "targetCourseId": string; "shiftDays": number };
    success: { status: 201; body: { "copies": ({ "sourceId": string; "id": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.practice-feedback.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean }; headers: {  } };
    errorCode: "unauthorized" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.practice-feedback.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "enabled": boolean };
    success: { status: 200; body: { "enabled": boolean }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "work.autotyper-flag.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enabled": boolean; "rule": "rhythm-uniformity-v1"; "forReview": boolean; "burstsChecked": number; "machineLikeBursts": number }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.plan.state.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "question": string | null; "purposes": ({ "nodeId": string; "purpose": string })[]; "terms": ({ "term": string; "definition": string; "kind": "term" | "abbreviation"; "aliases"?: (string)[] })[]; "updatedAt": string | null; "stateVersion": string; "lastClearedVersion": string; "dues"?: ({ "nodeId": string; "dueOn": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.plan.state.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "question": string | null; "purposes": ({ "nodeId": string; "purpose": string })[]; "terms": ({ "term": string; "definition": string; "kind": "term" | "abbreviation"; "aliases"?: (string)[] })[]; "expectedStateVersion": string; "dues"?: ({ "nodeId": string; "dueOn": string })[] };
    success: { status: 200; body: { "question": string | null; "purposes": ({ "nodeId": string; "purpose": string })[]; "terms": ({ "term": string; "definition": string; "kind": "term" | "abbreviation"; "aliases"?: (string)[] })[]; "updatedAt": string | null; "stateVersion": string; "lastClearedVersion": string; "dues"?: ({ "nodeId": string; "dueOn": string })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "work.imports.preview.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "fileBase64": string; "fileName": string | null };
    success: { status: 200; body: { "importId": string; "manifestSha256": string; "source": "import"; "evidenceKind": "imported"; "fileFormat": "docx"; "content": { "schemaVersion": 4; "nodes": ({ "type": "paragraph"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic" | "imported")[] } | { "type": "footnote"; "text": string })[] } | { "type": "heading"; "id": string; "level": 1 | 2 | 3; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic" | "imported")[] })[] } | { "type": "bulletItem"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic" | "imported")[] } | { "type": "footnote"; "text": string })[] } | { "type": "quote"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic" | "imported")[] } | { "type": "footnote"; "text": string })[] } | { "type": "table"; "id": string; "rows": ((string)[])[]; "header": boolean; "stripes": boolean; "landscape": boolean; "merges"?: ({ "column": number; "columnSpan": number; "row": number; "rowSpan": number })[] })[]; "sources": ({  })[] }; "traces": ({ "traceKind": "comment" | "deletion" | "insertion"; "count": number })[]; "omitted": ({ "omittedKind": "comment" | "endnote" | "equation" | "field" | "footnote" | "headerFooter" | "image" | "table" | "textBox"; "count": number })[]; "rawByteLength": number; "fileName": string | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "invalid_document" | "import_not_allowed" | "not_found" | "unavailable";
  };
  "work.changes-since-review-structured.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "reviewedRevision": number | null; "currentRevision": number; "fromRevision": number | null; "toRevision": number | null; "changed": boolean; "blocks": ({ "kind": "paragraph" | "bulletItem" | "quote"; "text": string; "change": "unchanged" | "removed" | "added" } | { "kind": "heading"; "level": number; "text": string; "change": "unchanged" | "removed" | "added" } | { "kind": "table"; "rows": ((string)[])[]; "header": boolean; "stripes": boolean; "landscape": boolean; "title"?: string; "source"?: string; "headerFill"?: string; "cellFills"?: ({ "color": string; "column": number; "row": number })[]; "merges"?: ({ "column": number; "columnSpan": number; "row": number; "rowSpan": number })[]; "change": "unchanged" | "removed" | "added" } | { "kind": "codeBlock"; "text": string; "language"?: string; "caption"?: string; "change": "unchanged" | "removed" | "added" })[]; "moves": ({ "nodeId": string; "state": "moved" | "changed"; "from": { "position": number; "heading": string | null }; "to": { "position": number; "heading": string | null } })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.submitted-round.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "fromRevision": number | null; "toRevision": number | null; "changed": boolean; "blocks": ({ "kind": "paragraph" | "bulletItem" | "quote"; "text": string; "change": "unchanged" | "removed" | "added" } | { "kind": "heading"; "level": number; "text": string; "change": "unchanged" | "removed" | "added" })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.exercise-rubric-publication.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null };
    success: { status: 200; body: { "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null; "publishedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "student.exercise-rubric-publication.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "publication": { "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null; "publishedAt": string; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] | null } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.exercise-rubric-definition.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "version": number; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "collaboration.comment-confirmation.post": {
    params: { "action": "confirm" | "send-back" };
    query: undefined;
    body: { "threadId": string } | { "note": string | null; "threadId": string };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "collaboration.comment-place.post": {
    params: undefined;
    query: undefined;
    body: { "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number }; "documentId": string; "threadId": string };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "institution.admin-course-opening-resolution.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "resolution": "kept" | "merged"; "targetCourseId": string | null };
    success: { status: 200; body: { "courseId": string; "resolution": "kept" | "merged" }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "institution.admin-course-openings.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "courses": ({ "courseId": string; "name": string; "academicYear": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "openedBy": string; "openedAt": string; "state": "pending" | "kept" | "merged"; "resolvedAt": string | null; "mergedInto": string | null; "similarCourseId": string | null })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.branding-logo.get": {
    params: { "hash": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: Blob; headers: { "cache-control"?: string; "etag"?: string; "x-content-type-options"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "institution.branding.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "shortLabel": string | null; "universityNameHr": string | null; "universityNameEn": string | null; "logo": { "url": string; "mediaType": "image/png" | "image/webp"; "width": number; "height": number; "sha256": string; "bytes": number } | null; "sourceUrl": string | null; "permissionNote": string | null; "updatedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "invalid_input" | "unavailable";
  };
  "institution.branding.put": {
    params: undefined;
    query: undefined;
    body: { "shortLabel": string; "universityNameHr": string | null; "universityNameEn": string | null; "sourceUrl": string | null; "permissionNote": string | null; "logoMediaType": "image/png" | "image/webp" | null; "logoBase64": string | null };
    success: { status: 200; body: { "shortLabel": string | null; "universityNameHr": string | null; "universityNameEn": string | null; "logo": { "url": string; "mediaType": "image/png" | "image/webp"; "width": number; "height": number; "sha256": string; "bytes": number } | null; "sourceUrl": string | null; "permissionNote": string | null; "updatedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.faculty-exam-terms.delete": {
    params: { "termId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "institution.faculty-exam-terms.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "terms": ({ "termId": string; "name": string; "startsOn": string; "sourceUrl": string; "addedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.faculty-exam-terms.post": {
    params: undefined;
    query: undefined;
    body: { "name": string; "startsOn": string; "sourceUrl": string };
    success: { status: 201; body: { "termId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "conflict" | "unavailable";
  };
  "institution.faculty-exam-terms.second.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "terms": ({ "termId": string; "parentTermId": string | null; "name": string; "startsOn": string; "endsOn": string | null; "kind": "regular" | "preterm" | "extraordinary" | null; "granularity": "period" | "written_window"; "sourceUrl": string; "scopeNote": string | null; "addedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.faculty-exam-terms.second.post": {
    params: undefined;
    query: undefined;
    body: { "name": string; "startsOn": string; "endsOn": string; "kind": "regular" | "preterm" | "extraordinary"; "granularity"?: "period" | "written_window"; "parentTermId"?: string; "scopeNote"?: string; "sourceUrl": string };
    success: { status: 201; body: { "termId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "not_found" | "invalid_input" | "conflict" | "unavailable";
  };
  "institution.faculty-exam-terms.second.student.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "primary": { "name": string; "startsOn": string; "endsOn": string | null; "kind": "regular" | "preterm" | "extraordinary" | null; "state": "current" | "upcoming"; "sourceUrl": string; "scopeNote": string | null; "writtenWindows": ({ "name": string; "startsOn": string; "endsOn": string; "state": "current" | "upcoming"; "sourceUrl": string; "scopeNote": string | null })[] } | null; "alsoCurrent": ({ "name": string; "startsOn": string; "endsOn": string | null; "kind": "regular" | "preterm" | "extraordinary" | null; "state": "current" | "upcoming"; "sourceUrl": string; "scopeNote": string | null; "writtenWindows": ({ "name": string; "startsOn": string; "endsOn": string; "state": "current" | "upcoming"; "sourceUrl": string; "scopeNote": string | null })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "institution.faculty-rules.student.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "rules": ({ "workType": "short_paper" | "essay" | "seminar_paper" | "bachelor_thesis" | "master_thesis" | "specialist_thesis" | "doctoral_thesis"; "versions": ({ "versionNo": number; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged"; "aiPurposes": ("formatting" | "proofreading" | "literature_search" | "transcription" | "translation")[]; "evidenceProfile": "basic" | "extended"; "importAllowed": boolean; "origin": "operator" | "administrator"; "publishedAt": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "institution.sessions-live.get": {
    params: undefined;
    query: { "afterIssuedAt"?: string; "afterSessionId"?: string };
    body: undefined;
    success: { status: 200; body: { "asOf": string; "total": number; "byRole": ({ "role": "institution_admin" | "network_engineer" | "mentor" | "teacher" | "student" | "none"; "sessions": number })[]; "byInstitution": ({ "institutionId": string; "sessions": number })[]; "sessions": ({ "sessionId": string; "issuedAt": string; "lastSeenAt": string; "userId": string; "role": "institution_admin" | "network_engineer" | "mentor" | "teacher" | "student" | "none"; "institutionId": string })[]; "next": { "afterIssuedAt": string; "afterSessionId": string } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "notifications.archive.post": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error";
  };
  "notifications.muted-kinds.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "kinds": ("comment_posted" | "assignment_version" | "submission_recorded" | "course_handover" | "deadline_reminder" | "returned_for_revision" | "mentorship_opened" | "message_posted" | "slot_requested" | "slot_proposed" | "questionnaire_opened")[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "notifications.muted-kinds.put": {
    params: undefined;
    query: undefined;
    body: { "kinds": ("comment_posted" | "assignment_version" | "submission_recorded" | "course_handover" | "deadline_reminder" | "returned_for_revision" | "mentorship_opened" | "message_posted" | "slot_requested" | "slot_proposed" | "questionnaire_opened")[] };
    success: { status: 200; body: { "kinds": ("comment_posted" | "assignment_version" | "submission_recorded" | "course_handover" | "deadline_reminder" | "returned_for_revision" | "mentorship_opened" | "message_posted" | "slot_requested" | "slot_proposed" | "questionnaire_opened")[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "notifications.restore.post": {
    params: { "id": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable" | "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error";
  };
  "notifications.snooze.post": {
    params: { "id": string };
    query: undefined;
    body: { "until": string };
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "ops.sessions-live.get": {
    params: undefined;
    query: { "afterIssuedAt"?: string; "afterSessionId"?: string };
    body: undefined;
    success: { status: 200; body: { "asOf": string; "total": number; "byRole": ({ "role": "institution_admin" | "network_engineer" | "mentor" | "teacher" | "student" | "none"; "sessions": number })[]; "byInstitution": ({ "institutionId": string; "sessions": number })[]; "sessions": ({ "sessionId": string; "issuedAt": string; "lastSeenAt": string; "userId": string; "role": "institution_admin" | "network_engineer" | "mentor" | "teacher" | "student" | "none"; "institutionId": string })[]; "next": { "afterIssuedAt": string; "afterSessionId": string } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "sources.search.post": {
    params: undefined;
    query: undefined;
    body: { "query": string };
    success: { status: 200; body: { "results": ({ "source": { "type": "book" | "chapter" | "article" | null; "title": string; "authors": ({ "name": string; "family"?: string; "given"?: string })[]; "year"?: number; "journal"?: string; "bookTitle"?: string; "publisher"?: string; "place"?: string; "volume"?: string; "issue"?: string; "pages"?: string }; "doi"?: string })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "invalid_json" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_input" | "unavailable" | "timeout";
  };
  "student.assignment-profile-tools.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "tools": ("formula" | "code" | "chem")[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.enrollments.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "enrollments": ({ "courseId": string; "courseName": string; "academicYear": string; "group": { "id": string; "name": string } | null; "enrolledAt": string; "semester"?: "winter" | "summer" | "full_year" | null; "ects"?: number | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "student.my-assignments.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignments": ({ "assignmentId": string; "title": string; "courseId": string; "courseName": string; "opensAt": string; "dueAt": string; "workState": "not_started" | "in_progress" | "submitted" | "returned" })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "student.source-proof.delete": {
    params: { "assignmentId": string; "sourceId": string; "proofId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-profile-tools.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "tools": ("formula" | "code" | "chem")[]; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.assignment-profile-tools.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "tools": ("formula" | "code" | "chem")[] };
    success: { status: 200; body: { "tools": ("formula" | "code" | "chem")[]; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "teacher.course-openings.post": {
    params: undefined;
    query: undefined;
    body: { "name": string; "academicYear": string; "aiPolicy": "prohibited" | "partially_allowed" | "encouraged" };
    success: { status: 201; body: { "outcome": "created"; "courseId": string; "name": string; "academicYear": string; "enrollmentCode": string; "enrollmentCodeValidUntil": string }; headers: { "cache-control"?: string } } | { status: 200; body: { "outcome": "existing"; "courseId": string; "name": string; "academicYear": string; "isMember": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "unavailable";
  };
  "work.checkpoints.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "name": string };
    success: { status: 200; body: { "outcome": "saved" | "already_saved"; "revision": number } | { "outcome": "no_saved_revision" }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "work.consultation-confirmation.post": {
    params: { "documentId": string; "recordId": string };
    query: undefined;
    body: { "state": "confirmed" | "objected"; "objection"?: string };
    success: { status: 201; body: { "state": "confirmed" | "objected"; "objection": string | null; "answeredAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable" | "conflict";
  };
  "institution.faculty-exam-term-proposals.confirm.post": {
    params: { "proposalId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "termId": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "institution.faculty-exam-term-proposals.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "proposals": ({ "proposalId": string; "name": string; "startsOn": string; "endsOn": string; "kind": "regular" | "preterm" | "extraordinary"; "granularity": "period" | "written_window"; "parent": { "name": string; "startsOn": string } | null; "scopeNote": string | null; "sourceUrl": string; "sourceSha256": string; "fetchedAt": string; "tool": string; "loadedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "institution.faculty-exam-term-proposals.post": {
    params: undefined;
    query: undefined;
    body: { "schema": "ductura-local-calendar-proposal/1"; "academicYear"?: string; "verifiedOn"?: string; "timezone": "Europe/Zagreb"; "dateSemantics"?: string; "demoOnly"?: boolean; "notApiPayload"?: boolean; "faculties": ({ "key": string; "name": string; "sourceUrl": string; "academicCalendarUrl"?: string; "calendarAnnouncementUrl"?: string })[]; "terms": ({ "faculty": string; "id": string; "name": string; "startsOn": string; "endsOn": string; "kind": "regular" | "preterm" | "extraordinary"; "granularity": "period" | "written_window"; "parentId"?: string; "sourceUrl": string; "scopeNote"?: string; "localTimeNote"?: string; "additionalSourceUrl"?: string })[]; "registrationNotes"?: ({ "faculty": string; "sourceUrl": string; "note": string })[]; "limitations"?: (string)[]; "facultyKey": string; "tool": string; "sources": ({ "url": string; "sha256": string; "fetchedAt": string })[] };
    success: { status: 200; body: { "added": number; "unchanged": number; "superseded": number }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "forbidden" | "invalid_input" | "conflict" | "unavailable";
  };
  "institution.faculty-exam-term-proposals.reject.post": {
    params: { "proposalId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "me.pins.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "pins": ({ "href": string; "label": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "me.pins.put": {
    params: undefined;
    query: undefined;
    body: { "pins": ({ "href": string; "label": string })[] };
    success: { status: 200; body: { "pins": ({ "href": string; "label": string })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "too_many_pins" | "invalid_pin_href" | "invalid_pin_label" | "unavailable";
  };
  "student.assignment-progress.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "assignments": ({ "assignmentId": string; "wordCount": number | null; "lastEditedAt": string | null; "hasFeedback": boolean; "feedbackUnread": boolean })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "teacher.note.delete": {
    params: { "noteId": string };
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "work.teacher-notes.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "notes": ({ "id": string; "text": string; "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number } | null; "createdAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.teacher-notes.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "text": string; "anchor": { "nodeId": string; "quote": string; "prefix": string; "suffix": string; "startHint": number; "endHint": number } | null };
    success: { status: 201; body: { "id": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "evidence.commit-four.post": {
    params: undefined;
    query: undefined;
    body: { "documentId": string; "clientTransactionId": string; "baseRevision": number; "segments": (string)[]; "document": string; "resolution"?: { "kind": "keep_local"; "conflictBaseRevision": number } };
    success: { status: 200; body: { "status": "committed" | "duplicate"; "duplicate"?: true; "revision": number; "receipt": { "status": "signed"; "signedReceipt": { "payload": { "receiptSchema": "ductus-evidence-receipt-v2"; "receiptId": string; "evidencePackageId": string; "documentId": string; "sessionId": string; "segmentId": string; "segmentHash": string; "predecessorSegmentHash": string | null; "previousReceiptId": string | null; "evidenceSchema": "ductus-evidence-segment-v2" | "ductus-evidence-segment-v3" | "ductus-evidence-segment-v4"; "evidenceProfileId": string; "sequenceFrom": number; "sequenceTo": number; "eventCount": number; "payloadBytes": number; "acceptedAt": string; "revision": number; "clientTransactionId": string; "evidenceDomainId": string; "principalId": string }; "payloadDigestSha256": string; "signature": { "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string }; "hybridSignature"?: { "hybridSchema": "ductura-hybrid-signature-v1"; "algorithm": ("Ed25519" | "ML-DSA-65")[]; "components": ({ "algorithm": "Ed25519"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string } | { "algorithm": "ML-DSA-65"; "keyId": string; "keyVersion": string; "signatureEncoding": "raw"; "signatureBase64Url": string })[] } } } }; headers: {  } } | { status: 202; body: { "status": "committed" | "duplicate"; "duplicate"?: true; "revision": number; "receipt": { "status": "pending_signature" } }; headers: { "retry-after"?: string } };
    errorCode: "forbidden" | "upgrade_required" | "unsupported_media_type" | "unauthenticated" | "too_large" | "timeout" | "bad_request" | "invalid" | "not_found" | "not_accepting" | "stale_base" | "chain_conflict" | "not_continuous" | "txid_reused" | "document_mismatch" | "unavailable";
  };
  "evidence.log-consistency.get": {
    params: undefined;
    query: { "firstSize": string; "day"?: string };
    body: undefined;
    success: { status: 200; body: { "checkpoint": { "day": string; "note": string; "treeSize": number; "rootHash": string }; "firstSize": number; "proof": (string)[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable" | "conflict";
  };
  "evidence.log-inclusion.get": {
    params: undefined;
    query: { "digest": string; "day"?: string };
    body: undefined;
    success: { status: 200; body: { "checkpoint": { "day": string; "note": string; "treeSize": number; "rootHash": string }; "leafIndex": number; "auditPath": (string)[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "evidence.log-keys.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "keys": ({ "algorithm": "Ed25519" | "ECDSA_P256_SHA256" | "RSA_PSS_SHA256"; "keyId": string; "keyVersion": string; "encoding": "spki-der"; "keyBase64Url": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "student.course.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "course": { "courseId": string; "name": string; "academicYear": string; "ects": number | null; "semester": "winter" | "summer" | "full_year" | null; "status": "mandatory" | "elective" | null; "holder": string | null; "hours": ({ "form": string; "hours": number | null })[]; "links": { "syllabus": string | null; "merlin": string | null; "studomat": string | null; "examTerms": string | null }; "source": "isvu_public" | "teacher" | null; "retrievedAt": string | null }; "assignments": ({ "assignmentId": string; "title": string; "courseId": string; "courseName": string; "opensAt": string; "dueAt": string; "workState": "not_started" | "in_progress" | "submitted" | "returned" })[]; "passingRules": { "elements": ({ "name": string | null; "points": number | null; "sharePercent": number | null; "threshold": { "value": number; "unit": "points" | "percent" } | null; "week": number | null; "date": string | null })[]; "passThreshold": { "value": number; "unit": "points" | "percent" } | null; "signatureCondition": string | null; "examCondition": string | null; "partialValidity": string | null; "gradeScale": ({ "grade": "5" | "4" | "3" | "2" | "1" | "pass" | "fail"; "minPoints": number | null })[]; "enteredByRole": "holder" | "teacher" | null; "enteredAt": string | null } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.course-passing-rules.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "courseId": string; "passingRules": { "elements": ({ "name": string | null; "points": number | null; "sharePercent": number | null; "threshold": { "value": number; "unit": "points" | "percent" } | null; "week": number | null; "date": string | null })[]; "passThreshold": { "value": number; "unit": "points" | "percent" } | null; "signatureCondition": string | null; "examCondition": string | null; "partialValidity": string | null; "gradeScale": ({ "grade": "5" | "4" | "3" | "2" | "1" | "pass" | "fail"; "minPoints": number | null })[]; "enteredByRole": "holder" | "teacher" | null; "enteredAt": string | null } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.course-passing-rules.put": {
    params: { "courseId": string };
    query: undefined;
    body: { "elements": ({ "name": string | null; "points": number | null; "sharePercent": number | null; "threshold": number | null; "thresholdUnit": "points" | "percent" | null; "week": number | null; "date": string | null })[]; "passThreshold": number | null; "passThresholdUnit": "points" | "percent" | null; "signatureCondition": string | null; "examCondition": string | null; "partialValidity": string | null; "gradeScale": ({ "grade": "5" | "4" | "3" | "2" | "1" | "pass" | "fail"; "minPoints": number | null })[] };
    success: { status: 200; body: { "courseId": string; "passingRules": { "elements": ({ "name": string | null; "points": number | null; "sharePercent": number | null; "threshold": { "value": number; "unit": "points" | "percent" } | null; "week": number | null; "date": string | null })[]; "passThreshold": { "value": number; "unit": "points" | "percent" } | null; "signatureCondition": string | null; "examCondition": string | null; "partialValidity": string | null; "gradeScale": ({ "grade": "5" | "4" | "3" | "2" | "1" | "pass" | "fail"; "minPoints": number | null })[]; "enteredByRole": "holder" | "teacher" | null; "enteredAt": string | null } | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "unavailable";
  };
  "addin.pair.post": {
    params: undefined;
    query: undefined;
    body: { "code": string; "application": "word" | "libreoffice" };
    success: { status: 200; body: { "token": string; "linkId": string; "assignmentId": string; "source": "addin_word" | "addin_libreoffice" }; headers: { "cache-control"?: string } };
    errorCode: "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json" | "not_found" | "invalid_input" | "unavailable";
  };
  "addin.records.post": {
    params: undefined;
    query: undefined;
    body: { "kind": "snapshot"; "trigger": "interval" | "save"; "text": string } | { "kind": "paste"; "characters": number };
    success: { status: 201; body: { "recordId": string; "source": "addin_word" | "addin_libreoffice"; "receivedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "too_many_attempts" | "unavailable";
  };
  "csp.report-uri.post": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json";
  };
  "csp.reports.post": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unsupported_media_type" | "invalid_json";
  };
  "institution.admin-actions.page.get": {
    params: undefined;
    query: { "action"?: "role_confirmed" | "role_revoked" | "rule_published" | "threshold_changed" | "hold_placed" | "hold_released" | "export_requested" | "export_approved"; "since"?: string; "until"?: string; "page"?: string };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "at": string; "actorRole": "institution_admin" | "registry_clerk" | "operator"; "action": "role_confirmed" | "role_revoked" | "rule_published" | "threshold_changed" | "hold_placed" | "hold_released" | "export_requested" | "export_approved"; "subjectRole": "teacher" | "institution_admin" | "network_engineer" | "registry_clerk" | null; "outcome": "completed"; "actorName": string | null })[]; "page": number; "pageSize": 50; "total": number }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "notifications.muted-kinds-all.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "kinds": ("comment_posted" | "assignment_version" | "submission_recorded" | "course_handover" | "deadline_reminder" | "returned_for_revision" | "mentorship_opened" | "message_posted" | "slot_requested" | "slot_proposed" | "questionnaire_opened" | "submission_received" | "revision_sent" | "mentorship_requested")[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "unavailable";
  };
  "notifications.muted-kinds-all.put": {
    params: undefined;
    query: undefined;
    body: { "kinds": ("comment_posted" | "assignment_version" | "submission_recorded" | "course_handover" | "deadline_reminder" | "returned_for_revision" | "mentorship_opened" | "message_posted" | "slot_requested" | "slot_proposed" | "questionnaire_opened" | "submission_received" | "revision_sent" | "mentorship_requested")[] };
    success: { status: 200; body: { "kinds": ("comment_posted" | "assignment_version" | "submission_recorded" | "course_handover" | "deadline_reminder" | "returned_for_revision" | "mentorship_opened" | "message_posted" | "slot_requested" | "slot_proposed" | "questionnaire_opened" | "submission_received" | "revision_sent" | "mentorship_requested")[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "notifications.work-events.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "kind": "submission_received" | "revision_sent" | "mentorship_requested"; "targetId": string; "studentId": string; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "ops.status.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "apiVersion": string; "serverVersion": string; "minClientVersion": string; "release": { "tag": string | null; "commit": string | null; "builtAt": string | null } }; headers: {  } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input";
  };
  "student.addin-link.delete": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "link": { "linkId": string; "state": "pending" | "expired" | "paired" | "revoked"; "source": "addin_word" | "addin_libreoffice" | null; "codeExpiresAt": string; "createdAt": string; "pairedAt": string | null; "revokedAt": string | null } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable";
  };
  "student.addin-link.get": {
    params: { "assignmentId": string };
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "link": { "linkId": string; "state": "pending" | "expired" | "paired" | "revoked"; "source": "addin_word" | "addin_libreoffice" | null; "codeExpiresAt": string; "createdAt": string; "pairedAt": string | null; "revokedAt": string | null } | null; "records": ({ "recordId": string; "linkId": string; "kind": "snapshot" | "paste"; "trigger": "interval" | "save" | null; "characters": number; "source": "addin_word" | "addin_libreoffice"; "receivedAt": string })[]; "recordCount": number }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "student.addin-link.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 201; body: { "code": string; "link": { "linkId": string; "state": "pending" | "expired" | "paired" | "revoked"; "source": "addin_word" | "addin_libreoffice" | null; "codeExpiresAt": string; "createdAt": string; "pairedAt": string | null; "revokedAt": string | null } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "student.addin-record.get": {
    params: { "assignmentId": string; "recordId": string };
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "recordId": string; "linkId": string; "kind": "snapshot" | "paste"; "trigger": "interval" | "save" | null; "characters": number; "source": "addin_word" | "addin_libreoffice"; "receivedAt": string; "text": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "student.deadline-request.delete": {
    params: { "assignmentId": string; "requestId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "request": { "id": string; "kind": "extension" | "late_exception"; "proposedAt": string; "reason": string; "state": "pending" | "approved" | "declined" | "withdrawn"; "response": string | null; "createdAt": string; "decidedAt": string | null } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "conflict" | "unavailable";
  };
  "student.deadline-request.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "kind": "extension" | "late_exception"; "proposedAt": string; "reason": string };
    success: { status: 201; body: { "request": { "id": string; "kind": "extension" | "late_exception"; "proposedAt": string; "reason": string; "state": "pending" | "approved" | "declined" | "withdrawn"; "response": string | null; "createdAt": string; "decidedAt": string | null } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "student.deadline-requests.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "requests": ({ "id": string; "kind": "extension" | "late_exception"; "proposedAt": string; "reason": string; "state": "pending" | "approved" | "declined" | "withdrawn"; "response": string | null; "createdAt": string; "decidedAt": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "support.network-tool-runs.post": {
    params: { "tool": string };
    query: undefined;
    body: { "confirm": true };
    success: { status: 200; body: { "run": { "runId": string; "tool": "connection_check" | "cache_clear"; "actorId": string; "startedAt": string; "finishedAt": string | null; "outcome": "completed" | "failed" | null; "resultCount": number | null }; "result": { "tool": "connection_check"; "checks": ({ "component": "main_database" | "logs_database" | "legal_database"; "state": "ok" | "unreachable" | "not_configured" })[]; "latencyMs": number } | { "tool": "cache_clear"; "cleared": ({ "cache": "session_idle_limits"; "entries": number })[] } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "too_many_attempts" | "unavailable";
  };
  "support.network-tools.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "tools": ({ "tool": "connection_check" | "cache_clear" | "stuck_job_restart"; "kind": "diagnostic" | "repair"; "available": boolean })[]; "runs": ({ "runId": string; "tool": "connection_check" | "cache_clear"; "actorId": string; "startedAt": string; "finishedAt": string | null; "outcome": "completed" | "failed" | null; "resultCount": number | null })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "teacher.assignment-status-export.get": {
    params: { "assignmentId": string };
    query: { "format": "csv" | "xlsx" };
    body: undefined;
    success: { status: 200; body: Blob; headers: { "content-disposition"?: string; "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "teacher.course-status-export.get": {
    params: { "courseId": string };
    query: { "format": "csv" | "xlsx" };
    body: undefined;
    success: { status: 200; body: Blob; headers: { "content-disposition"?: string; "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "teacher.deadline-calendar.get": {
    params: undefined;
    query: { "from": string; "to": string };
    body: undefined;
    success: { status: 200; body: { "items": ({ "kind": "assignment_due" | "milestone_due" | "extension" | "late_exception" | "consultation" | "mentorship_due" | "mentorship_milestone"; "at": string; "day": string; "title": string; "label": string | null; "state": "requested" | "countered" | "confirmed" | null; "assignmentId": string; "courseId": string | null; "courseName": string | null; "mentorshipId": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "teacher.deadline-request-decision.post": {
    params: { "assignmentId": string; "requestId": string };
    query: undefined;
    body: { "decision": "approve"; "reasonId": "justified" | "technical" | "agreement"; "response"?: string } | { "decision": "decline"; "response"?: string };
    success: { status: 200; body: { "request": { "id": string; "studentId": string; "kind": "extension" | "late_exception"; "proposedAt": string; "reason": string; "state": "pending" | "approved" | "declined" | "withdrawn"; "response": string | null; "decidedBy": string | null; "createdAt": string; "decidedAt": string | null; "recordId": string | null } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.deadline-requests.get": {
    params: { "assignmentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "requests": ({ "id": string; "studentId": string; "kind": "extension" | "late_exception"; "proposedAt": string; "reason": string; "state": "pending" | "approved" | "declined" | "withdrawn"; "response": string | null; "decidedBy": string | null; "createdAt": string; "decidedAt": string | null; "recordId": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.interview-question-suggestions.post": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "revision": number; "truncated": boolean; "questions": (string)[] }; headers: {  } };
    errorCode: "unauthorized" | "origin_missing" | "origin_mismatch" | "cross_site" | "not_found" | "work_not_submitted" | "ai_budget_exceeded" | "ai_disabled" | "unavailable";
  };
  "work.milestone-versions.compare.get": {
    params: { "documentId": string };
    query: { "from": string; "to": string };
    body: undefined;
    success: { status: 200; body: { "from": string; "to": string; "blocks": ({ "kind": "paragraph" | "bulletItem" | "quote"; "change": "unchanged" | "removed" | "added"; "text": string } | { "kind": "heading"; "level": number; "change": "unchanged" | "removed" | "added"; "text": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "work.milestone-versions.confirm.post": {
    params: { "documentId": string; "milestoneId": string; "versionId": string };
    query: undefined;
    body: { "contentSha256": string };
    success: { status: 200; body: { "versionId": string; "confirmedMinute": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "import_not_found" | "import_manifest_mismatch" | "import_expired" | "import_not_allowed" | "unavailable";
  };
  "work.milestone-versions.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "versions": ({ "versionId": string; "milestoneId": string; "source": "import"; "evidenceKind": "imported"; "fileFormat": "docx" | "odt"; "rawByteLength": number; "confirmedMinute": string; "sharedMinute": string | null })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.milestone-versions.post": {
    params: { "documentId": string; "milestoneId": string };
    query: undefined;
    body: { "fileBase64": string };
    success: { status: 201; body: { "versionId": string; "milestoneId": string; "contentSha256": string; "source": "import"; "evidenceKind": "imported"; "fileFormat": "docx" | "odt"; "content": { "schemaVersion": 2; "nodes": ({ "type": "paragraph"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "heading"; "id": string; "level": 1 | 2 | 3; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "bulletItem"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] } | { "type": "quote"; "id": string; "children": ({ "type": "text"; "text": string; "marks": ("bold" | "italic")[] })[] })[]; "sources": ({  })[] }; "rawByteLength": number; "expiresAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "invalid_document" | "import_not_allowed" | "not_found" | "unavailable";
  };
  "work.milestone-versions.share.post": {
    params: { "documentId": string; "milestoneId": string; "versionId": string };
    query: undefined;
    body: { [key: string]: unknown };
    success: { status: 200; body: { "versionId": string; "sharedMinute": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "unavailable";
  };
  "course.weekly-plan-material.get": {
    params: { "courseId": string; "materialId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: Blob; headers: { "content-disposition"?: string; "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "infrastructure.permission.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "permission": "infrastructure"; "grantedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "ops.app-state.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "current": { "state": "running" | "stopped"; "message": string | null; "changedAt": string | null }; "changes": ({ "changeId": number; "state": "running" | "stopped"; "message": string | null; "reason": string; "changedAt": string; "actorId": string; "actorInstitutionId": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "ops.app-state.put": {
    params: undefined;
    query: undefined;
    body: { "state": "running" | "stopped"; "reason": string; "message"?: string | null };
    success: { status: 200; body: { "change": { "changeId": number; "state": "running" | "stopped"; "message": string | null; "reason": string; "changedAt": string; "actorId": string; "actorInstitutionId": string } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthenticated" | "forbidden" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict" | "unavailable";
  };
  "ops.infrastructure-permissions.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "permission": "infrastructure"; "grants": ({ "permissionId": string; "userId": string; "institutionId": string; "grantedAt": string; "inForce": boolean })[]; "events": ({ "eventId": string; "action": "granted" | "revoked"; "permissionId": string; "userId": string; "institutionId": string; "operatorId": string; "at": string })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "ops.infrastructure-permissions.post": {
    params: undefined;
    query: undefined;
    body: { "userId": string };
    success: { status: 200; body: { "permission": "infrastructure"; "permissionId": string; "userId": string; "institutionId": string; "grantedAt": string; "changed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthenticated" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "ops.infrastructure-revocations.post": {
    params: undefined;
    query: undefined;
    body: { "userId": string };
    success: { status: 200; body: { "permission": "infrastructure"; "permissionId": string | null; "userId": string; "institutionId": string; "revokedAt": string | null; "changed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthenticated" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "unavailable";
  };
  "platform.app-state.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "state": "running" | "stopped"; "message": string | null; "changedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "invalid_input" | "unavailable";
  };
  "profile.presence.get": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "status": "online" | "busy" | "away" | null }; headers: {  } };
    errorCode: "unauthorized" | "unavailable";
  };
  "profile.presence.put": {
    params: undefined;
    query: undefined;
    body: { "status": "online" | "busy" | "away" | null };
    success: { status: 200; body: { "status": "online" | "busy" | "away" | null }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "student.course-weekly-plan.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "courseId": string; "weeks": ({ "weekNumber": number; "title": string | null; "startsOn": string | null; "note": string | null; "materials": ({ "materialId": string; "kind": "presentation" | "literature"; "title": string; "fileName": string | null; "mediaType": "application/pdf" | "application/vnd.openxmlformats-officedocument.presentationml.presentation" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | null; "byteSize": number | null; "url": string | null; "addedAt": string })[]; "assignments": ({ "assignmentId": string; "title": string; "dueAt": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.course-week-materials.delete": {
    params: { "courseId": string; "materialId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "courseId": string; "weeks": ({ "weekNumber": number; "title": string | null; "startsOn": string | null; "note": string | null; "materials": ({ "materialId": string; "kind": "presentation" | "literature"; "title": string; "fileName": string | null; "mediaType": "application/pdf" | "application/vnd.openxmlformats-officedocument.presentationml.presentation" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | null; "byteSize": number | null; "url": string | null; "addedAt": string })[]; "assignments": ({ "assignmentId": string; "title": string; "dueAt": string })[] })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "teacher.course-week-materials.post": {
    params: { "courseId": string; "weekNumber": string };
    query: undefined;
    body: { "kind": "presentation" | "literature"; "title": string; "fileName": string | null; "fileBase64": string | null; "url": string | null };
    success: { status: 200; body: { "courseId": string; "weeks": ({ "weekNumber": number; "title": string | null; "startsOn": string | null; "note": string | null; "materials": ({ "materialId": string; "kind": "presentation" | "literature"; "title": string; "fileName": string | null; "mediaType": "application/pdf" | "application/vnd.openxmlformats-officedocument.presentationml.presentation" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | null; "byteSize": number | null; "url": string | null; "addedAt": string })[]; "assignments": ({ "assignmentId": string; "title": string; "dueAt": string })[] })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "teacher.course-week.put": {
    params: { "courseId": string; "weekNumber": string };
    query: undefined;
    body: { "title": string | null; "startsOn": string | null; "note": string | null; "assignmentIds": (string)[] };
    success: { status: 200; body: { "courseId": string; "weeks": ({ "weekNumber": number; "title": string | null; "startsOn": string | null; "note": string | null; "materials": ({ "materialId": string; "kind": "presentation" | "literature"; "title": string; "fileName": string | null; "mediaType": "application/pdf" | "application/vnd.openxmlformats-officedocument.presentationml.presentation" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | null; "byteSize": number | null; "url": string | null; "addedAt": string })[]; "assignments": ({ "assignmentId": string; "title": string; "dueAt": string })[] })[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "unavailable" | "unsupported_media_type" | "invalid_json" | "invalid_input";
  };
  "teacher.course-weekly-plan.get": {
    params: { "courseId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "courseId": string; "weeks": ({ "weekNumber": number; "title": string | null; "startsOn": string | null; "note": string | null; "materials": ({ "materialId": string; "kind": "presentation" | "literature"; "title": string; "fileName": string | null; "mediaType": "application/pdf" | "application/vnd.openxmlformats-officedocument.presentationml.presentation" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document" | null; "byteSize": number | null; "url": string | null; "addedAt": string })[]; "assignments": ({ "assignmentId": string; "title": string; "dueAt": string })[] })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "work.milestone-versions.file-facts.get": {
    params: { "documentId": string; "versionId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "versionId": string; "source": "import"; "statedBy": "file"; "facts": { "createdAt": string | null; "modifiedAt": string | null; "editingMinutes": number | null; "revisionCount": number | null; "application": "Microsoft Word" | "LibreOffice" | "Apache OpenOffice" | "ONLYOFFICE" | "WPS Office" | "Apple Pages" | "Google Docs" | "other" | null; "applicationVersion": string | null; "trackedChangeCount": number | null; "rsidCount": number | null } }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "infrastructure.metrics.get": {
    params: undefined;
    query: { "range"?: "5m" | "15m" | "1h" };
    body: undefined;
    success: { status: 200; body: { "permission": "infrastructure"; "at": string; "range": "5m" | "15m" | "1h"; "sampleIntervalSeconds": number; "cluster": { "serversReporting": number }; "host": { "cores": number | null; "coreLimit": number | null; "cpuBusyPercent": number | null; "load1": number | null; "load5": number | null; "load15": number | null; "memoryTotalBytes": number | null; "memoryAvailableBytes": number | null; "memoryLimitBytes": number | null; "memoryUsedBytes": number | null; "uptimeSeconds": number | null }; "process": { "uptimeSeconds": number; "residentBytes": number | null }; "connections": { "mainDatabase": "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno"; "logsDatabase": "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno"; "legalDatabase": "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno"; "storage": "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno"; "signing": "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno"; "queue": "ok" | "nedostupno" | "nije_konfigurirano" | "nije_provjereno" }; "series": ({ "at": string; "cpuBusyPercent": number | null; "load1": number | null; "memoryUsedBytes": number | null; "residentBytes": number | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "me.profile-photo-image.get": {
    params: { "hash": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: Blob; headers: { "cache-control"?: string; "etag"?: string; "x-content-type-options"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "me.profile-photo.delete": {
    params: undefined;
    query: undefined;
    body: undefined;
    success: { status: 204; body: undefined; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unavailable";
  };
  "me.profile-photo.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "photo": { "url": string; "mediaType": "image/png" | "image/jpeg"; "width": number; "height": number; "sha256": string; "bytes": number; "updatedAt": string } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "invalid_input" | "unavailable";
  };
  "me.profile-photo.put": {
    params: undefined;
    query: undefined;
    body: { "imageBase64": string };
    success: { status: 200; body: { "photo": { "url": string; "mediaType": "image/png" | "image/jpeg"; "width": number; "height": number; "sha256": string; "bytes": number; "updatedAt": string } }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "notifications.course-announcements.list.get": {
    params: undefined;
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "notifications": ({ "id": string; "kind": "course_announcement"; "targetId": string; "courseId": string; "createdAt": string; "readAt": string | null; "archivedAt"?: string | null; "snoozedUntil"?: string | null })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "ops.alarm-acknowledgments.post": {
    params: undefined;
    query: undefined;
    body: { "alarmId": string };
    success: { status: 200; body: { "alarmId": string; "acknowledgedAt": string; "acknowledgedBy": string; "changed": boolean }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthenticated" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "unavailable";
  };
  "ops.alarms.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "alarms": ({ "alarmId": string; "kind": "ready_database" | "ready_storage" | "ready_queue" | "ready_signing"; "category": "operational" | "security"; "firstRaisedAt": string; "lastRaisedAt": string; "raiseCount": number; "resolvedAt": string | null; "acknowledgedAt": string | null; "acknowledgedBy": string | null })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "ops.incident-updates.post": {
    params: undefined;
    query: undefined;
    body: { "incidentId": string; "state": "investigating" | "identified" | "monitoring" | "resolved"; "note": string; "publicMessage": string | null };
    success: { status: 200; body: { "incidentId": string; "institutionId": string | null; "alarmId": string | null; "state": "investigating" | "identified" | "monitoring" | "resolved"; "publicMessage": string | null; "openedAt": string; "updatedAt": string; "resolvedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthenticated" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "conflict" | "unavailable";
  };
  "ops.incidents.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "incidents": ({ "incidentId": string; "institutionId": string | null; "alarmId": string | null; "state": "investigating" | "identified" | "monitoring" | "resolved"; "publicMessage": string | null; "openedAt": string; "updatedAt": string; "resolvedAt": string | null })[]; "journal": ({ "entryId": string; "kind": "alarm_acknowledged" | "incident_opened" | "incident_updated"; "alarmId": string | null; "incidentId": string | null; "state": "investigating" | "identified" | "monitoring" | "resolved" | null; "note": string | null; "publicMessage": string | null; "operatorId": string; "at": string })[]; "truncated": boolean }; headers: { "cache-control"?: string } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "ops.incidents.post": {
    params: undefined;
    query: undefined;
    body: { "institutionId": string | null; "alarmId": string | null; "state": "investigating" | "identified" | "monitoring"; "note": string; "publicMessage": string | null };
    success: { status: 200; body: { "incidentId": string; "institutionId": string | null; "alarmId": string | null; "state": "investigating" | "identified" | "monitoring" | "resolved"; "publicMessage": string | null; "openedAt": string; "updatedAt": string; "resolvedAt": string | null }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthenticated" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "forbidden" | "not_found" | "unavailable";
  };
  "platform.service-notices.get": {
    params: undefined;
    query: { [key: string]: unknown };
    body: undefined;
    success: { status: 200; body: { "notices": ({ "incidentId": string; "everyone": boolean; "state": "investigating" | "identified" | "monitoring" | "resolved"; "message": string; "openedAt": string; "updatedAt": string; "resolvedAt": string | null })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "student.accommodation-kinds.put": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "kinds": ("dictation" | "screen_reader" | "dyslexia" | "non_native_language")[] };
    success: { status: 200; body: { "marked": boolean; "kinds"?: ("dictation" | "screen_reader" | "dyslexia" | "non_native_language")[]; "considerations"?: ("large_insertions" | "uniform_rhythm" | "long_pauses" | "many_revisions")[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "conflict" | "unavailable";
  };
  "student.assessment-publication.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "publication": { "id": string; "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null; "replaces": string | null; "publishedAt": string; "criteria": ({ "id": string; "title": string; "levels": ({ "label": string; "descriptor": string })[] })[] | null } | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "student.course-announcements.get": {
    params: { "courseId": string };
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "courseId": string; "announcements": ({ "announcementId": string; "groupId": string | null; "title": string; "body": string; "authorId": string; "correctsId": string | null; "createdAt": string })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "student.evidence-export.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: undefined; headers: { "content-disposition"?: string; "cache-control"?: string; "x-content-sha256"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "unavailable";
  };
  "student.work-sources.check.post": {
    params: { "assignmentId": string; "sourceId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "sourceId": string; "via": "doi" | "isbn" | null; "status": "found" | "not_found" | "mismatch" | "no_identifier"; "differences": ("title" | "author" | "year")[] }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "not_found" | "unavailable" | "forbidden" | "timeout";
  };
  "teacher.assessment-publication.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null };
    success: { status: 200; body: { "id": string; "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null; "replaces": string | null; "publishedAt": string }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.assessment-publications.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "rubricVersion": number; "works": ({ "documentId": string; "feedback": string | null })[] };
    success: { status: 200; body: { "publications": ({ "documentId": string; "created": boolean; "publication": { "id": string; "rubricVersion": number; "selectedLevels": ({ "criterionId": string; "level": 0 | 1 | 2 })[]; "feedback": string | null; "replaces": string | null; "publishedAt": string } })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.comments-publish.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "requestKey": string; "documentIds": (string)[] };
    success: { status: 200; body: { "items": ({ "documentId": string; "outcome": "published"; "published": number } | { "documentId": string; "outcome": "skipped"; "reason": "no_drafts" })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.course-announcements.get": {
    params: { "courseId": string };
    query: { "before"?: string };
    body: undefined;
    success: { status: 200; body: { "courseId": string; "announcements": ({ "announcementId": string; "groupId": string | null; "title": string; "body": string; "authorId": string; "correctsId": string | null; "createdAt": string })[]; "nextBefore": string | null }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "forbidden" | "not_found" | "invalid_input" | "unavailable";
  };
  "teacher.course-announcements.post": {
    params: { "courseId": string };
    query: undefined;
    body: { "title": string; "body": string; "groupId"?: string | null; "correctsId"?: string | null };
    success: { status: 201; body: { "announcement": { "announcementId": string; "groupId": string | null; "title": string; "body": string; "authorId": string; "correctsId": string | null; "createdAt": string } }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
  "teacher.deadline-extension-some.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "scope": "some"; "requestKey": string; "studentIds": (string)[]; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" };
    success: { status: 200; body: { "items": ({ "studentId": string; "outcome": "extended"; "extension": { "id": string; "scope": "one" | "all"; "studentId": string | null; "previousDueAt": string; "dueAt": string; "reasonId": "justified" | "technical" | "agreement" | "all" | null; "createdBy": string; "createdAt": string }; "existingSubmissionsUnchanged": boolean } | { "studentId": string; "outcome": "skipped"; "reason": "not_later" })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "teacher.returns-for-revision.post": {
    params: { "assignmentId": string };
    query: undefined;
    body: { "requestKey": string; "documentIds": (string)[]; "comment": string; "revisionDueAt"?: string };
    success: { status: 200; body: { "items": ({ "documentId": string; "outcome": "returned"; "return": { "id": string; "state": "returned_for_revision"; "round": number; "comment": string; "revisionDueAt": string | null; "returnedAt": string } } | { "documentId": string; "outcome": "skipped"; "reason": "not_submitted" })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "work.event-explanations.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "explanations": ({ "explanationId": string; "eventId": string; "context": "own_notes" | "dictated" | "own_earlier_text" | "moved_within_work" | "other"; "text": string | null; "supersedes": string | null; "createdAt": string })[] }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "work.event-explanations.post": {
    params: { "documentId": string };
    query: undefined;
    body: { "eventId": string; "context": "own_notes" | "dictated" | "own_earlier_text" | "moved_within_work" | "other"; "text"?: string | null; "supersedes"?: string | null };
    success: { status: 201; body: { "explanationId": string; "createdAt": string }; headers: {  } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "not_found" | "conflict" | "unavailable";
  };
  "institution.action-log.get": {
    params: undefined;
    query: { "from": string; "to": string; "after"?: string };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": null } | { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": number }; headers: {  } };
    errorCode: "unauthorized" | "forbidden" | "invalid_input" | "unavailable";
  };
  "ops.action-log.get": {
    params: undefined;
    query: { "from": string; "to": string; "after"?: string };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": null } | { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": number }; headers: {  } };
    errorCode: "unauthenticated" | "forbidden" | "invalid_input" | "unavailable";
  };
  "student.action-log.get": {
    params: undefined;
    query: { "from": string; "to": string; "after"?: string };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": null } | { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": number }; headers: {  } };
    errorCode: "unauthorized" | "invalid_input" | "unavailable";
  };
  "student.work-grade.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "official": false; "grade": { "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "justificationId": string; "publishedAt": string } | null; "history": ({ "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "justificationId": string; "publishedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.course-action-log.get": {
    params: { "courseId": string };
    query: { "from": string; "to": string; "after"?: string };
    body: undefined;
    success: { status: 200; body: { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": null } | { "entries": ({ "seq": number; "at": string; "actorKind": "account" | "system"; "actorId": string | null; "actorRole": "student" | "teacher" | "institution_admin" | "app_admin" | "network_engineer" | "registry_clerk" | "operator" | null; "actorName": { "givenName": string; "familyName": string } | null; "systemJob": "signing" | "submission_verdict" | "reconstruction" | "chain_check" | "daily_root" | "backup" | "retention" | null; "action": "login_succeeded" | "logout" | "session_created" | "session_expired" | "session_revoked" | "access_denied" | "work_read" | "sessions_viewed" | "log_read" | "app_state_changed" | "infrastructure_permission_granted" | "infrastructure_permission_revoked" | "network_tool_run" | "job_completed" | "job_failed" | "assignment_created" | "assignment_changed" | "deadline_changed" | "criteria_changed" | "grade_given" | "grade_changed" | "submission_returned" | "exam_mode_enabled" | "accommodation_approved"; "subjectKind": "none" | "account" | "session" | "institution" | "work" | "app_state_change" | "infrastructure_permission" | "network_tool_run" | "assignment" | "course"; "subjectId": string | null; "requestId": string | null; "sessionId": string | null; "deviceLabel": string | null })[]; "next": number }; headers: {  } };
    errorCode: "unauthorized" | "not_found" | "invalid_input" | "unavailable";
  };
  "teacher.work-grade.get": {
    params: { "documentId": string };
    query: undefined;
    body: undefined;
    success: { status: 200; body: { "official": false; "current": { "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "published": boolean; "justificationId": string | null; "authorId": string; "recordedAt": string } | null; "shown": { "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "published": boolean; "justificationId": string | null; "authorId": string; "recordedAt": string } | null; "history": ({ "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "published": boolean; "justificationId": string | null; "authorId": string; "recordedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "unauthorized" | "not_found" | "unavailable";
  };
  "teacher.work-grade.put": {
    params: { "documentId": string };
    query: undefined;
    body: { "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "reason": string | null; "publish": boolean };
    success: { status: 200; body: { "official": false; "current": { "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "published": boolean; "justificationId": string | null; "authorId": string; "recordedAt": string } | null; "shown": { "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "published": boolean; "justificationId": string | null; "authorId": string; "recordedAt": string } | null; "history": ({ "id": string; "grade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail"; "previousGrade": "1" | "2" | "3" | "4" | "5" | "pass" | "fail" | null; "reason": string | null; "published": boolean; "justificationId": string | null; "authorId": string; "recordedAt": string })[] }; headers: { "cache-control"?: string } };
    errorCode: "origin_missing" | "origin_mismatch" | "cross_site" | "body_too_large" | "body_timeout" | "content_length_invalid" | "content_length_mismatch" | "body_stream_error" | "unauthorized" | "forbidden" | "not_found" | "conflict" | "unsupported_media_type" | "invalid_json" | "invalid_input" | "unavailable";
  };
};
