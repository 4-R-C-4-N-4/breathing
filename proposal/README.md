# Proposal: a practice as things done together

Not in use. This folder is for settling the shape before all 123 practices move to it.

Today a practice is a row of breaths, and everything else is a sentence beside it. Here a **beat** is a list of things you do at the same time: with the breath, the mind, the voice and the body.

## The structure

```ts
type Practice = {
  names: Name[]
  lineages: Word[]
  essence: Stage[]     // ours
  guide: Guide         // ours
  versions: Version[]  // one per source
}

type Version = {
  passage: Passage     // where it says so
  aims?: Word[]        // what it's for, there
  uses?: Word[]        // cold water, a helper
  stages: Stage[]
  session?: Session
  findings?: Finding[]
}

type Stage = {
  repeat?: Range
  minutes?: Range
  until?: Word         // the sign to move on
  throughout?: Act[]   // all the way through
  beats?: Act[][]      // one after another
}

type Act = {
  do: Verb             // fixed list
  on?: Word            // open list
  how?: How[]          // slow, soft, long...
  // breath only
  via?, seconds?, count?, until?
}
```

- **Verbs** are fixed: [44 of them](verbs.json), such as `in`, `hold`, `picture`, `attend`, `chant`, `tense`. The verb says whether it is breath, mind, voice or body.
- **Words** are open: [each one](words.json) is defined once, in one line. A word can be `near` another, so the karate *tanden* and the aikido *One-Point* are both found under the lower belly.
- **Essence**, **guide** and **versions** all use the same `Stage`. There is one shape to learn.
- **Free text** left: the names, a one-line summary, a safety note and the source passage. The steps on the page are written from the data.

## Six practices

The JSON under each is its whole essence. The name opens the full file.

### [Golden thread breath](practices/golden-thread-breath.json)

*An image.* The breath out lasts until the thread falls. The image sets the pace, which the current record leaves out.

<img src="drawings/golden-thread-breath.svg" alt="Golden thread breath: what the breath, mind, voice and body do together" width="360">

```json
[
  {
    "beats": [[{ "do": "out", "how": ["long"], "until": "thread-falls" }, { "do": "picture", "on": "golden-thread" }]]
  }
]
```

### [Six gates](practices/tiantai-six-gates.json)

*Attention, no instructed breath.* You move on when a gate feels coarse. The current guide covers two of the six.

<img src="drawings/tiantai-six-gates.svg" alt="Six gates: what the breath, mind, voice and body do together" width="360">

```json
[
  { "throughout": [{ "do": "count", "on": "breath", "count": 10 }] },
  { "throughout": [{ "do": "follow", "on": "breath" }] },
  { "throughout": [{ "do": "calm", "on": "mind" }] },
  { "throughout": [{ "do": "contemplate", "on": "breath" }] },
  { "throughout": [{ "do": "contemplate", "on": "watching-mind" }] },
  { "throughout": [{ "do": "attend", "on": "pure-mind" }] }
]
```

### [Jesus Prayer](practices/hesychast-jesus-prayer-breath.json)

*A prayer.* Today it is stored as "in, out", the same as 21 other practices, running and labour pushing among them.

<img src="drawings/hesychast-jesus-prayer-breath.svg" alt="Jesus Prayer: what the breath, mind, voice and body do together" width="360">

```json
[
  {
    "throughout": [{ "do": "attend", "on": "heart" }],
    "beats": [
      [{ "do": "in" }, { "do": "say", "on": "jesus-prayer", "words": "Lord Jesus Christ" }],
      [{ "do": "out" }, { "do": "say", "on": "jesus-prayer", "words": "have mercy on me" }]
    ]
  }
]
```

### [Ibuki](practices/karate-ibuki.json)

*Body work.* The belly stays tense all the way through, while the rest lets go after each breath out.

<img src="drawings/karate-ibuki.svg" alt="Ibuki: what the breath, mind, voice and body do together" width="360">

```json
[
  {
    "throughout": [{ "do": "tense", "on": "tanden" }],
    "beats": [
      [{ "do": "in" }],
      [
        { "do": "out", "how": ["strong", "audible"] },
        { "do": "tense", "on": "trunk" },
        { "do": "tense", "on": "legs" }
      ]
    ]
  }
]
```

### [Box breathing](practices/box-breathing.json)

*Only mechanics, two studies.* The counts are proportions. One study gives 4 seconds a side, the other 3 to 10, and both match.

<img src="drawings/box-breathing.svg" alt="Box breathing: what the breath, mind, voice and body do together" width="360">

```json
[
  {
    "beats": [
      [{ "do": "in", "count": 1 }],
      [{ "do": "hold", "count": 1 }],
      [{ "do": "out", "count": 1 }],
      [{ "do": "hold", "count": 1 }]
    ]
  }
]
```

### [Modified Valsalva](practices/modified-valsalva.json)

*A clinical manoeuvre with a trial result.* `closed` means no air gets through. The trial result stays with its version, unchanged.

<img src="drawings/modified-valsalva.svg" alt="Modified Valsalva: what the breath, mind, voice and body do together" width="360">

```json
[
  { "beats": [[{ "do": "out", "via": "closed", "how": ["strong"] }]] },
  { "throughout": [{ "do": "lie" }, { "do": "lift", "on": "legs" }] }
]
```

**About these six:** I wrote them from the sources, and nobody else has read them yet. The Lancet page for the Valsalva trial wouldn't open, so that file holds only what our record already says. The current golden thread guide runs 10 rounds of 10 breaths, though its source asks for 10 to 15 breaths. Here it runs 10.

## How it answers the hard questions

**What is essence?** The least you must do for it to still be this practice. What isn't in it can vary, so there is no separate field for that.

**Who decides it?** We do, so it is marked as ours on the page. The check refuses any part that no source backs, and any guide that drops a part.

**What if sources disagree?** Each keeps its own version. In the *Haṭha Yoga Pradīpikā*, Bhrāmarī is humming like a bee. In the *Gheraṇḍa Saṃhitā* you close your ears, hold and listen inward. The check shows that the second has none of the first's essence, so they are probably two practices with one name.

**What does the player do?** It shows and says what each beat holds, not only "in" and "out". A stage or a breath with an `until` waits for a tap, as open holds do now.

**What does comparing look like?** These are the nearest matches by essence, worked out from the data:

| Practice | Nearest |
| --- | --- |
| Jesus Prayer | Pas-i anfas (Sufi), Coptic arrow prayer |
| Six gates | Taoist tuning of the breath, Zen breath counting |
| Aikido ki breathing | Zhan zhuang standing |
| Golden thread | Hypnobirthing surge breathing |

**What happens to approvals?** Sources, passages, findings and names don't change, so those 416 approvals stay. All 136 versions and every essence are new claims. Someone who didn't write them has to read them against the source.

## What still doesn't fit

I also tried it on [the hardest cases](hard-cases.json): the 72 practices that now have something left out, no sequence, or a breath that is only watched. 71 can be written in it. That file is a test, not a set of checked records.

- **Left out today:** by my count, 54 of 60 things get a typed place. Another 4 need the source opened again, because our record only says that something exists. The last 2 don't fit: testing to find your own pace, and a habit kept through the day.
- **No sequence today:** 9 of 11 can be written. Plāvinī only describes a result, and the clinical alternate nostril study points to a handout we don't have.
- **Numbers of force:** the Valsalva pressure, 40 mm Hg, has no field.
- **Atmosphere:** Dadirri becomes "listen to everything around you, let your thoughts grow calm". That is the instruction, not all of its spirit. The summary line still has to carry the rest.

## Try it

```sh
node --test proposal/proposal.test.mjs
node proposal/tools.mjs   # the check, and the steps it writes
node proposal/draw.mjs    # the drawings
```
