// Registered 2026-11-14 (reported*) and 2026-11-13 (others). Persisted Cypher query keys (Cypher text in cypher/queries.md). Owned by the app id, valid on every site.
export const QUERY_KEYS = {
  assignedToLinkingPages: '1b23b344-927c-4284-a17b-34bb30ef3836',
  assignedToRemoteLinks: '934faa30-9d03-4ca2-8ac4-7353ed101ece',
  reportedToLinkingPages: '6c1c696f-c9cc-4418-8f14-c625524e31ab',
  reportedToRemoteLinks: 'b7f08432-069e-4ebe-87f4-a7d993d2b834',
  pageByAri: 'a8eab086-52c6-402a-9ac0-905fd90dc4ea',
  // "Who worked on this?" (src/retrieval/people.js). Registered 2026-11-21 from a the development site browser session
  // with cypher/register.js (201, version 1, active).
  pageToAssignees: '9b770834-d25e-4e82-8c81-72a9316a30eb',
  pageToReporters: '545e4909-5a28-41ed-94d9-e11652d0ed4e',
  // Every ExternalDocument the clerk can see, which includes what the app's own graph:connector loaded from the
  // older records system (src/connector/). Registered 2026-11-28 from a the development site browser session (201, v1, active).
  // Also registered that day and left unused: userCreatedDocuments (ea79331b-...) and userCollaboratedDocuments
  // (e94f145c-...), which walk from a person to documents; both returned 0 rows on the development site for documents the
  // connector loaded with createdBy, owners and mapUsers set, so the archive is matched on the requester's words.
  connectorDocuments: 'ff3143ed-354a-4bde-983c-ad49cb4ea080',
  // Whiteboards and databases a person created or contributed to (card #3, src/retrieval/forms.js). Registered
  // 2026-12-03 from a the development site browser session (201, active). Need read:graph:whiteboard:confluence and
  // read:graph:database:confluence.
  userCreatedWhiteboards: '2d14b204-7c90-4506-9f56-daac154aba39',
  userContributedWhiteboards: 'cae1a6c7-f7f8-4138-8a24-bb50d9ed2199',
  userCreatedDatabases: '1a8c1b52-6e0a-4a39-9079-2c12186f7243',
  userContributedDatabases: '4212394b-a98b-4b3f-826d-459377bcfb4c',
  // Mail (card S1, src/retrieval/mail.js): a custodian's work item to the messages and conversations that mention it,
  // from the app's connector (src/connector/). Registered 2026-12-04 from a the development site browser session (201, v1, active).
  // Need read:graph:message:external and read:graph:conversation:external.
  workItemMessages: '85236de6-2060-4f82-8342-5e17dba3ee2e',
  workItemConversations: '54967976-5b19-4c76-968f-240090f68fce',
  // Pages a person created, contributed to or is mentioned in (src/retrieval/personpages.js).
  // Registered 2026-12-17 with cypher/register.js, version 1.
  userCreatedPages: 'b170cf1f-1eff-4ec4-8c53-b712614fefaf',
  userContributedPages: 'ba2c5f60-c13c-440d-a84d-e876c65c8381',
  userMentionedPages: 'c3659e79-4959-4993-8d84-5efc9414ff8e',
};
