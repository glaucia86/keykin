# How Keykin recognizes a companion

## From local activity to traits

The [worker](../src/reader.ts) applies the existing record precedence, yearly UTC bounds and duplicate filters before counting. Choose one year at a time, starting with 2026. Logs and pasted reports provide estimates. Missing days, a truncated folder or a sparse report can change the result. The app never treats a high token total as a reward.

| Signal | Measurement | Visible result |
| --- | --- | --- |
| Coding period | Each accepted usage increment casts one vote in the local time zone of the importing device. The periods run from 05–11, 11–17, 17–22 and 22–05. | A single winning period gives Honey, Lagoon, Rose or Moonstone eyes. A tie or daily report gives neutral Pearl. The clock at page load controls the room separately. |
| Peak month | Largest monthly UTC total. Earlier month wins ties. | Month index plus two, modulo six, chooses a key symbol. The month selector changes color and keycap for a monthly portrait. |
| Frequency | For at least two active dates, round 100 times the number of intervals between active dates divided by the number of calendar days separating first and last. One date gives zero. | Round frequency divided by 20 to obtain one of six LED patterns. |
| Token composition | Compare uncached input, cached input and output across contributing months only when the split is complete. | The leading category gives dotted, ribbed or woven housing. Ties and incomplete splits give satin housing. |
| Active duration | Within each file, sum gaps of at most 30 minutes between accepted increments. Across files with positive sums, use the upper median. | Antenna classes are under 15 minutes, 15 to under 45 and at least 45. With no usable interval, including a daily report, the antenna stays neutral. |
| Rhythm | A burst requires three active dates, at least half of the intervals exactly one day long and a total span of at least twice the active date count. | Round 82 plus 0.52 times frequency plus eight for a burst. This gives the reference BPM, independent of raw token volume. |
| Distribution | Bin active dates by their zero-based UTC day of year modulo eight. Divide each bin by the largest, scale to six and round. | Add three times the step index and the zero-based peak month to each bin, modulo seven. [Signature v1](../src/music.ts) plays these notes using the archetype, personality and reference BPM. |

The [identity rules](../src/identity.ts) choose the first matching archetype. [The rig](../src/expression.ts) applies its movement on top of the personality.

| Archetype | Condition | Movement |
| --- | --- | --- |
| Deep Diver | Long active duration | Bows forward and focuses |
| Night Owl | 22–05 wins | Sleepy eyes and slow nod |
| Early Builder | 05–11 wins | Stretches and springs up |
| Weekend Warrior | At least two active dates and at least 60% of them on Saturday or Sunday UTC, rounded to a whole percent | Steps and raises a hand |
| Burst Coder | Qualifying burst | Short bursts of key presses |
| The Consistent | At least five active dates and frequency of 55 or more | Sways and nods to the beat |
| The Explorer | All remaining profiles | Looks around and turns |

## Continuity and transfer

The first import uses the existing normalized monthly activity seed modulo six to choose the crew member. It assigns a random local serial and UTC creation date. Future imports keep this identity. A new year, appearance code, archetype, reference BPM or motif changes the edition. Repeating the same profile reselects the existing edition. A visit to an earlier edition can be replayed without adding a duplicate shelf entry. Monthly previews and color switches are temporary.

Six-character codes retain the original mixed-radix fields and decoder in range zero. Twenty additional ranges represent five eye finishes and four shell textures. The ear field also carries antenna class for new codes. Codes transfer the visible wardrobe and a coarse rhythm. Only the private backup transfers the precise tempo, serial, history, accessories, archetype and melody. Public visitors have an unknown birth date.

For each owner or guest, the first week unlocks a stud, 30 days a cuff, 100 interactions a star, and the first calendar anniversary a party hat. Page arrivals and late-night visits are excluded from the interaction count. Seven days since the last recorded visit or interaction triggers a reunion. Nothing expires. See [privacy](privacy.md) for storage scope and erasure.

Use `npm test` to check synthetic timestamps, missing intervals, year boundaries, report validation and legacy Kin Codes. Run `npm run test:e2e -- identity.spec.mts` for clock simulation, repeated imports, shelf comparison, opt-in reload, file validation, transfer into a second browser context, erasure and milestones.

Run `node test/profiles.mjs test-results/profiles` after compilation to check 480 public appearance combinations and seven synthetic profiles through the reader, identity and audio code. It writes a JSON comparison and a 21-second WAV with three seconds of each profile. Each profile is synthesized twice and compared sample by sample. A second comparison varies only the archetype to check instrument differences.
