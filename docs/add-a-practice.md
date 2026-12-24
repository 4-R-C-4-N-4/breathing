# Add a practice

One practice is one file: `data/practices/<name>.json`. The file name becomes its permanent id, so `box-breathing.json` is `tech-box-breathing` everywhere else. Once someone has reviewed the practice, the check refuses a rename.

1. **Source.** If the book or paper isn't in `data/sources/` yet, add it there. Copy a neighbour and set its `review` to `{ "status": "draft", "collector": "your-name" }`.
2. **Practice.** Write the file. Start from the example below. Most editors complete and explain each field from the `$schema` line.
3. **Check.** `npm run data:check` names the file, the place and the fix.
4. **Second reader.** Someone who didn't write it opens the source and runs `npm run review -- <name>` to see what to compare, then `npm run review -- <name> --as their-name`.

That's all. Record ids, patterns, citations, review hashes, the player's guide list and the edition id are made for you. A practice that nobody has reviewed yet can be merged: it stays off the site and out of the download until step 4.

```json
{
  "$schema": "../../format/0.3/practice.schema.json",
  "collectors": ["your-name"],
  "names": [{ "text": "Sample breath", "lang": "en" }],
  "lineages": ["hatha-yoga"],
  "guide": {
    "for": ["calm"],
    "summary": "One line for the card.",
    "steps": ["Sit comfortably.", "Breathe in through your nose, then out through pursed lips."],
    "minutes": 5,
    "stages": [
      { "phases": [{ "do": "in", "via": "nose", "seconds": 3 }, { "do": "out", "via": "mouth", "seconds": 5, "cue": "Purse your lips" }] }
    ]
  },
  "versions": [
    {
      "passage": { "source": "src-sample", "locator": "Chapter 2, p. 14", "summary": "What the passage says, in your own words." },
      "phases": [
        { "do": "in", "via": "nose", "seconds": [2, 3] },
        { "do": "out", "via": "mouth", "seconds": [4, 6], "detail": "Through pursed lips." }
      ],
      "session": { "minutes": 10, "schedule": "Twice a day." }
    }
  ]
}
```

`guide` is ours: friendly words and a comfortable default pace. `versions` is theirs: what each source says, and nothing it doesn't. Use `readingOnly` with a reason instead of `guide` when there is nothing to follow.

Two more things a guide can hold: `note`, a line to read before starting, such as who should skip it. And `"open": true` on a hold, which lets the player count up until the person taps to breathe.

The same practice in another source is another entry in `versions`, with a `key` such as `"gheranda"`. It isn't a second file.

## The words

A list is closed only where the player or the drawing has to act on the word. Everywhere else you can write what the source calls for.

| Closed | Words |
| --- | --- |
| `do` | `in`, `out`, `hold` (kept still on purpose), `rest` (a gap the source leaves alone: breathe normally or wait) |
| `via` | `nose`, `mouth`, `left nostril`, `right nostril` |
| `sound` | `hum`, `audible`, `silent` (the source asks for silence) |
| `for` | `calm`, `sleep`, `focus`, `energy`, `meditation`, `pregnancy`, `heart`, `breath-hold`, `performance`, `lungs` |

Leave a field out when the source doesn't say. That is different from `silent` or `rest`, which claim something.

Traditions (`lineages`), `settings`, source `kind` and the `kind` of an omission are open. [vocabulary.json](../data/vocabulary.json) says what each word in use means. A new word works at once. The check prints a hint in case it was a typo, and one line in that file makes the word official.

## When it doesn't seem to fit

| The source says | Write |
| --- | --- |
| "two to three seconds" | `"seconds": [2, 3]` |
| "about fifteen seconds" | `"seconds": 15, "about": true` |
| "eight steps", "six pulse beats" | `"count": 8` on the phase and `"countedIn": "steps"` on the version |
| "as long as is comfortable", "until you must breathe" | `"lasting": "as long as is comfortable"` |
| "through pursed lips", "in puffs", "on the sound xu" | `"detail": "In short puffs."` on the phase |
| "through the nose if you can" | `"via": "nose", "detail": "The mouth is allowed."` |
| thirty breaths, then a hold | `stages`, with `"repeat": 30` on the first one |
| "breathe normally for a minute between sets" | a stage with `{ "do": "rest", "seconds": 60 }` |
| "keep the sides equal at an easy pace" | `"count": 1` on each phase and `"timing": "Equal sides at an easy pace."` |
| a posture, a muscle lock, an image, a prayer | `omissions`, with a `kind` and a `description` |
| "twice a day for three months" | `"schedule"` inside `session` |
| the lengths, but in a different place than the description | `"numbersFrom"` on the version, written like `passage` |
| nothing about the order of the breath | `unmappedReason` instead of `phases`. Never borrow the order from another text |

If it still doesn't fit, put it in `notes` in plain words. That note is the real example the next format version needs, so add the case to `fixtures/0.3/awkward-versions.json` when you extend it.

## Reading and reviewing

- Read the whole passage in its source, with its qualifications and tables. An abstract, a snippet or an unchecked translation isn't enough.
- Paraphrase. Don't commit scans, full texts or long quotations.
- For a study, include outcomes that didn't change. Follow the results table when the abstract disagrees with it, and say so in `limitations`.
- `workingNotes` is for the reviewer: what was unclear, what you left out and why. It is never published.
- Add your name to `collectors` when you change what a source is said to say. Nobody listed there can review the file.
- An edit cancels the review of the part it touches, and only that part. Changes to `guide` need no review.
- Start a file in `research/leads/` only for work you can't finish, such as a source you couldn't open.
