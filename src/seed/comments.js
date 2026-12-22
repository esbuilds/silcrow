// Fictional comments the seeder adds to the sample's work items (card T1), so a work item listed as a record has a
// discussion to read, release and redact. Pure. Every comment says it is fictional. The phone number is in the
// 555-0100 to 555-0199 range reserved for fiction. Jira records the person who runs the seed as each comment's
// author, so the text never names a speaker. Dates and figures agree with the seeded pages (P402, P403).
const TAG = '(Fictional sample comment.)';
export const SAMPLE_PHONE = '(502) 555-0147';

export const SEED_COMMENTS = {
  W12: [ // Citizen complaint: long red at 5th and Main
    `A resident phoned the Streets desk on September 9. The red at 5th and Main held her close to three minutes at 7:40 a.m. Callback number ${SAMPLE_PHONE}. ${TAG}`,
    `Pulled the controller log for the week of September 7. The cycle at 5th and Main runs 120 seconds in the morning peak. Passed to the Main corridor retiming. ${TAG}`,
    `Called the resident back on October 5 and told her the cycle was cut on October 2. The reply letter is drafted and waiting on the director. ${TAG}`,
  ],
  W11: [ // Retime signals on the Main corridor
    `New timing plan loaded October 2. Cycle length cut from 120 seconds to 90 seconds between 3rd and 9th. ${TAG}`,
    `Field check October 8, 7:30 to 8:15 a.m. at 5th and Main. Longest wait on red was 88 seconds. ${TAG}`,
  ],
};

// One seeder task per comment, in order, for the work items this site seeded (refs: the seeded work item refs).
export const commentTasks = refs => Object.entries(SEED_COMMENTS)
  .filter(([ref]) => refs === null || refs.includes(ref))
  .flatMap(([ref, list]) => list.map((_, n) => ({ op: 'comment', ref, n })));

// A fresh seed state: Build adds the comments itself, and says so on the state.
export const COMMENTS_PLANNED = { commentsPlanned: true };

// Whether the setup page offers "Add the sample comments": only on a site whose seed came before the comments existed
// (its state has no commentsPlanned), once that seed has filed its sample, and only until the comments are all there.
// A fresh Build never shows it, at any step, whether or not a comment task was skipped. st: the stored seed state.
export const needsComments = st => !!st?.sampleRequestKey && !st.commentsPlanned
  && (!st.comments || (st.todo || []).some(t => t.op === 'comment'));

export const commentText = task => SEED_COMMENTS[task.ref]?.[task.n] ?? null;
