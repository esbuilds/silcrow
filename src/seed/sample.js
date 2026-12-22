// The sample request the setup page seeds: labeled request R4's scope, phrase and labels, unchanged,
// so the benchmark stays clean (R4 is not held out). The text is R4's sentence word for word, after
// two sentences of why the (fictional) requester needs it; they change the order on screen, not what
// is found or what is responsive (test/sample.test.js). One custodian, 12 records to decide, and the
// keyword phrase misses two responsive pages the graph finds through Cassi Owens's work items.
export const SAMPLE = {
  labelId: 'R4',
  custodian: 'Cassi Owens', from: '2026-09-01', to: '2027-02-28', keywordPhrase: 'Main Street signal timing',
  keywordMisses: ['P402', 'P403'], // Corridor retiming field notes (W11), Complaint reply draft, 5th and Main (W12)
  summary: 'Public records request: Main Street signal timing',
  text: 'My car was hit at 5th and Main on September 14 by a driver who ran the red. My insurer needs to know what the city knew about that signal and what it changed, and my claim closes two weeks from today. ' +
    'Records about traffic signal timing on Main Street, including complaints and any changes made this fall.',
};

// The request "Seed a follow-up question" files (card S2): a different question about the same intersection, so
// it isn't a copy of the first. ("Seed another sample request" still files SAMPLE again.) No custodian, as before: the clerk runs the keyword search and adds the
// person it suggests. The same custodian's work items lead to the same pages, so the pages released or withheld on
// the first sample show that decision here, and the rest are decided fresh. It has no labels and no answer key.
export const FOLLOW_UP = {
  custodian: null, from: SAMPLE.from, to: SAMPLE.to, keywordPhrase: '5th and Main',
  summary: 'Public records request: complaints about the signal at 5th and Main',
  text: 'I am following up on the September 14 crash at 5th and Main. ' +
    "Complaints the city received about the traffic signal at 5th and Main since September 2026, the city's replies, and any change to the signal controller's firmware this fall.",
};
