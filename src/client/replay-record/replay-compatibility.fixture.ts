// Synthetic v3 record frozen at 69165aa5 with buildRecordV3 from replay-record-v3.fixture.ts.
// Plan from src/components/replay/ReplayView.v3.test.ts, “reads every document”:
// [[citeAndFootnote, typeAt(3, " Tekst.")], [state => state.tr.delete(1, 3)]].
export const recordV3 = {
  "startDocument": "{\"nodes\":[{\"children\":[],\"id\":\"00000000-0000-4000-8000-000000000000\",\"type\":\"paragraph\"}],\"schemaVersion\":3,\"sources\":[]}",
  "segments": [
    "{\"canonicalization\":\"RFC8785-JCS\",\"captureContext\":{\"editorModel\":\"prosemirror\",\"transactionFormat\":\"ductus-edit-steps-v3\"},\"documentId\":\"rad-izmisljeni-v3\",\"events\":[{\"afterDocumentHash\":\"06bbb52a263b9f6d98a40cd86bb9b89268156473a7917726c3f3f42e975780aa\",\"beforeDocumentHash\":\"b6d1831785f40ae90b5a44a70d28b401913eecd347f02961f14874734fcd9141\",\"sequence\":1,\"source\":\"editor\",\"steps\":[{\"source\":{\"authors\":[{\"family\":\"Sintetičnić\",\"given\":\"Ana\",\"kind\":\"person\"}],\"id\":\"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb\",\"place\":\"Zagreb\",\"publisher\":\"Sintetični nakladnik\",\"title\":\"Sintetični izvor\",\"type\":\"book\",\"year\":2021},\"stepType\":\"sourceSet\"},{\"from\":1,\"slice\":{\"content\":[{\"locator\":\"7\",\"sourceId\":\"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb\",\"type\":\"citation\"}]},\"stepType\":\"replace\",\"to\":1},{\"from\":2,\"slice\":{\"content\":[{\"text\":\"Sintetična bilješka.\",\"type\":\"footnote\"}]},\"stepType\":\"replace\",\"to\":2}]},{\"afterDocumentHash\":\"694f9240eb05a480e06e72432e000b19710bebdf402b3112c7a813f5fb985608\",\"beforeDocumentHash\":\"06bbb52a263b9f6d98a40cd86bb9b89268156473a7917726c3f3f42e975780aa\",\"sequence\":2,\"source\":\"editor\",\"steps\":[{\"from\":3,\"slice\":{\"content\":[{\"text\":\" Tekst.\",\"type\":\"text\"}]},\"stepType\":\"replace\",\"to\":3}]}],\"evidenceProfileId\":\"standard-v1\",\"evidenceSchema\":\"ductus-evidence-segment-v2\",\"finalDocumentHash\":\"694f9240eb05a480e06e72432e000b19710bebdf402b3112c7a813f5fb985608\",\"hashAlgorithm\":\"sha256\",\"initialDocumentHash\":\"b6d1831785f40ae90b5a44a70d28b401913eecd347f02961f14874734fcd9141\",\"observedEndedAt\":\"2026-10-20T10:00:00.000Z\",\"observedStartedAt\":\"2026-10-20T10:00:00.000Z\",\"predecessorSegmentHash\":null,\"segmentId\":\"segment-v3-1\",\"sequenceFrom\":1,\"sequenceTo\":2,\"sessionId\":\"sesija-izmisljena\"}",
    "{\"canonicalization\":\"RFC8785-JCS\",\"captureContext\":{\"editorModel\":\"prosemirror\",\"transactionFormat\":\"ductus-edit-steps-v3\"},\"documentId\":\"rad-izmisljeni-v3\",\"events\":[{\"afterDocumentHash\":\"d04c319a90d5588d812f2ad4a9323393096e98a2d6ee4129b1c0afd313484c93\",\"beforeDocumentHash\":\"694f9240eb05a480e06e72432e000b19710bebdf402b3112c7a813f5fb985608\",\"sequence\":3,\"source\":\"editor\",\"steps\":[{\"from\":1,\"removedSha256\":\"833e44f4ff4f0890755c3fd101444da0b603150dd8602b04170f12869bebd0ef\",\"stepType\":\"replace\",\"to\":3}]}],\"evidenceProfileId\":\"standard-v1\",\"evidenceSchema\":\"ductus-evidence-segment-v2\",\"finalDocumentHash\":\"d04c319a90d5588d812f2ad4a9323393096e98a2d6ee4129b1c0afd313484c93\",\"hashAlgorithm\":\"sha256\",\"initialDocumentHash\":\"694f9240eb05a480e06e72432e000b19710bebdf402b3112c7a813f5fb985608\",\"observedEndedAt\":\"2026-10-20T10:01:00.000Z\",\"observedStartedAt\":\"2026-10-20T10:01:00.000Z\",\"predecessorSegmentHash\":\"1a31560fb1e2a46f606de5938320f9b927585952571ce5300a7cc134d697816e\",\"segmentId\":\"segment-v3-2\",\"sequenceFrom\":3,\"sequenceTo\":3,\"sessionId\":\"sesija-izmisljena\"}"
  ],
  "head": {
    "segmentHash": "7b0e3217395364246d994f4089702cb0d33334499f7305a76ab792a989a367dd",
    "segmentCount": 2
  },
  "resumeDocuments": {}
} as const;

// Synthetic bytes frozen at c2d1199f using buildRecord (v1) and buildRecordV4 (v4 and v5) from revision zero.

// v1: composition insert, then bold.
export const recordV1 = {
  "startDocument": "{\"nodes\":[{\"children\":[],\"id\":\"00000000-0000-4000-8000-000000000000\",\"type\":\"paragraph\"}],\"schemaVersion\":1}",
  "segments": [
    "{\"canonicalization\":\"RFC8785-JCS\",\"captureContext\":{\"editorModel\":\"prosemirror\",\"transactionFormat\":\"ductus-edit-steps-v1\"},\"documentId\":\"doc-test-z1\",\"events\":[{\"afterDocumentHash\":\"0afd3f28eb80626108bc1b112d85f32a698d9ec2b3f28718b29cde6f2fcc291c\",\"beforeDocumentHash\":\"a102ced8a59b446a86c135c8d87d3ddf9f889e4ac93bcbc1857cd7c2c73ad14b\",\"sequence\":1,\"source\":\"composition\",\"steps\":[{\"from\":1,\"slice\":{\"content\":[{\"text\":\"Miš\",\"type\":\"text\"}]},\"stepType\":\"replace\",\"to\":1}]},{\"afterDocumentHash\":\"790fa31daa94c7031d3bb2b8b834d3388de12754d8822a2f12b83932a26a940e\",\"beforeDocumentHash\":\"0afd3f28eb80626108bc1b112d85f32a698d9ec2b3f28718b29cde6f2fcc291c\",\"sequence\":2,\"source\":\"editor\",\"steps\":[{\"from\":1,\"mark\":{\"type\":\"bold\"},\"stepType\":\"addMark\",\"to\":4}]}],\"evidenceProfileId\":\"standard-v1\",\"evidenceSchema\":\"ductus-evidence-segment-v2\",\"finalDocumentHash\":\"790fa31daa94c7031d3bb2b8b834d3388de12754d8822a2f12b83932a26a940e\",\"hashAlgorithm\":\"sha256\",\"initialDocumentHash\":\"a102ced8a59b446a86c135c8d87d3ddf9f889e4ac93bcbc1857cd7c2c73ad14b\",\"observedEndedAt\":\"2026-10-20T10:00:00.000Z\",\"observedStartedAt\":\"2026-10-20T10:00:00.000Z\",\"predecessorSegmentHash\":null,\"segmentId\":\"segment-1\",\"sequenceFrom\":1,\"sequenceTo\":2,\"sessionId\":\"session-test\"}"
  ],
  "head": {
    "segmentHash": "e887443cc3a2c0eff490cac404d3808cb4c73188c9f1a42e6b3254b8136cd620",
    "segmentCount": 1
  },
  "resumeDocuments": {}
} as const;

// v4: citation-form insert, then underline.
export const recordV4 = {
  "startDocument": "{\"nodes\":[{\"children\":[],\"id\":\"00000000-0000-4000-8000-000000000000\",\"type\":\"paragraph\"}],\"schemaVersion\":4,\"sources\":[]}",
  "segments": [
    "{\"canonicalization\":\"RFC8785-JCS\",\"captureContext\":{\"editorModel\":\"prosemirror\",\"transactionFormat\":\"ductus-edit-steps-v4\"},\"documentId\":\"ogledni-v4\",\"events\":[{\"afterDocumentHash\":\"dfc20c7d1b0b7fa32e6d8e235a91857190044a912bd1ebd188d9881d62ddf942\",\"beforeDocumentHash\":\"52da86d9b1344b46cf3028d3cf891bbc78a70a860b4c4e481c792a77b66557d5\",\"sequence\":1,\"source\":\"citation-form\",\"steps\":[{\"from\":1,\"slice\":{\"content\":[{\"text\":\"Izvor\",\"type\":\"text\"}]},\"stepType\":\"replace\",\"to\":1}]}],\"evidenceProfileId\":\"standard-v1\",\"evidenceSchema\":\"ductus-evidence-segment-v3\",\"finalDocumentHash\":\"dfc20c7d1b0b7fa32e6d8e235a91857190044a912bd1ebd188d9881d62ddf942\",\"hashAlgorithm\":\"sha256\",\"initialDocumentHash\":\"52da86d9b1344b46cf3028d3cf891bbc78a70a860b4c4e481c792a77b66557d5\",\"observedEndedAt\":\"2026-12-09T10:00:00.000Z\",\"observedStartedAt\":\"2026-12-09T10:00:00.000Z\",\"predecessorSegmentHash\":null,\"segmentId\":\"segment-v4-1\",\"sequenceFrom\":1,\"sequenceTo\":1,\"sessionId\":\"sesija-izmisljena-v4\"}",
    "{\"canonicalization\":\"RFC8785-JCS\",\"captureContext\":{\"editorModel\":\"prosemirror\",\"transactionFormat\":\"ductus-edit-steps-v4\"},\"documentId\":\"ogledni-v4\",\"events\":[{\"afterDocumentHash\":\"60987a6b8a6a9e42e26cbc8801a83cf36d7df933acfab726db8df039e80917bb\",\"beforeDocumentHash\":\"dfc20c7d1b0b7fa32e6d8e235a91857190044a912bd1ebd188d9881d62ddf942\",\"sequence\":2,\"source\":\"editor\",\"steps\":[{\"from\":1,\"mark\":{\"type\":\"underline\"},\"stepType\":\"addMark\",\"to\":6}]}],\"evidenceProfileId\":\"standard-v1\",\"evidenceSchema\":\"ductus-evidence-segment-v2\",\"finalDocumentHash\":\"60987a6b8a6a9e42e26cbc8801a83cf36d7df933acfab726db8df039e80917bb\",\"hashAlgorithm\":\"sha256\",\"initialDocumentHash\":\"dfc20c7d1b0b7fa32e6d8e235a91857190044a912bd1ebd188d9881d62ddf942\",\"observedEndedAt\":\"2026-12-09T10:01:00.000Z\",\"observedStartedAt\":\"2026-12-09T10:01:00.000Z\",\"predecessorSegmentHash\":\"891a358f0b4117f0590645746c19298ac40f2e7a983e784f1013764b2b75cd53\",\"segmentId\":\"segment-v4-2\",\"sequenceFrom\":2,\"sequenceTo\":2,\"sessionId\":\"sesija-izmisljena-v4\"}"
  ],
  "head": {
    "segmentHash": "9bc07e99411653d73936b978652929d42678a3e1681813c5678acfd7effb9d5d",
    "segmentCount": 2
  },
  "resumeDocuments": {}
} as const;

// v5: editor insert, then strike.
export const recordV5 = {
  "startDocument": "{\"nodes\":[{\"children\":[],\"id\":\"00000000-0000-4000-8000-000000000000\",\"type\":\"paragraph\"}],\"schemaVersion\":5,\"sources\":[]}",
  "segments": [
    "{\"canonicalization\":\"RFC8785-JCS\",\"captureContext\":{\"editorModel\":\"prosemirror\",\"transactionFormat\":\"ductus-edit-steps-v5\"},\"documentId\":\"ogledni-v5\",\"events\":[{\"afterDocumentHash\":\"095f82e03497764cfca6e2d5abf92fc3e3a62d92e3c58eca834c9ac7b12b4600\",\"beforeDocumentHash\":\"f13ed1c53be800bd11a7d111e386241e95aa31220a9b62d9a5d967899d360cba\",\"sequence\":1,\"source\":\"editor\",\"steps\":[{\"from\":1,\"slice\":{\"content\":[{\"text\":\"Višak\",\"type\":\"text\"}]},\"stepType\":\"replace\",\"to\":1}]},{\"afterDocumentHash\":\"55e2cb6ae38a77b5b3762b03d29a406e9fe519f3ad189bd10728b0fb517179c9\",\"beforeDocumentHash\":\"095f82e03497764cfca6e2d5abf92fc3e3a62d92e3c58eca834c9ac7b12b4600\",\"sequence\":2,\"source\":\"editor\",\"steps\":[{\"from\":1,\"mark\":{\"type\":\"strike\"},\"stepType\":\"addMark\",\"to\":6}]}],\"evidenceProfileId\":\"standard-v1\",\"evidenceSchema\":\"ductus-evidence-segment-v2\",\"finalDocumentHash\":\"55e2cb6ae38a77b5b3762b03d29a406e9fe519f3ad189bd10728b0fb517179c9\",\"hashAlgorithm\":\"sha256\",\"initialDocumentHash\":\"f13ed1c53be800bd11a7d111e386241e95aa31220a9b62d9a5d967899d360cba\",\"observedEndedAt\":\"2026-12-09T10:00:00.000Z\",\"observedStartedAt\":\"2026-12-09T10:00:00.000Z\",\"predecessorSegmentHash\":null,\"segmentId\":\"segment-v4-1\",\"sequenceFrom\":1,\"sequenceTo\":2,\"sessionId\":\"sesija-izmisljena-v4\"}"
  ],
  "head": {
    "segmentHash": "14c4e57e4d95c25a24a9d83b9bcec51e76a83da85480c451e874cfa2be529929",
    "segmentCount": 1
  },
  "resumeDocuments": {}
} as const;
