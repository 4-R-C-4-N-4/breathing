# Breathmark — a field guide to breathing

**Ivy Darling · breathing · Product and technical design · Draft 0.1 · 2026-12-23**

[Goals](../GOALS.md) · [Catalog](#catalog) · [Release plan](#release-plan)

A breath mark in a score tells a musician where to pause. In this library, each practice leaves a small mark of its own: a diagram you can recognize across different texts and traditions. **Breathmark** is a working title. The repository and web address stay `breathing`.

> **Direction, 2026-12-23:** guided practice comes first for every technique. This replaces the reference-only default, approval gates and restricted modes below. See [GOALS](../GOALS.md).

## Scope

Build a mobile-first comparative library with an optional player. Ship an installable, offline-capable website first. Plan for iOS and Android editions without making the website depend on them. Today the repository serves a placeholder from `main`; everything below is proposed.

The first edition targets twelve cited entries, not twelve players. A complete article with no guidance belongs alongside a playable one. Exclude diagnosis, treatment recommendations, recording, breath sensing, accounts, submissions, leaderboards and streaks.

## Three ways in

| Entry | First question | First interaction |
| --- | --- | --- |
| Practice | What would I like to do? | Choose an intention, then a reviewed practice and **Begin**. |
| Explore | What did this tradition teach? | Open a tradition, author or work and follow a passage to its interpretations. |
| Compare | Where else does this rhythm appear? | Pick **Compare** on an entry and choose a suggested match or search for another. |

**Practice** is visible on the home page without a preliminary tab tap. A first-time visitor can tap *Settle → a suitable card → Begin* with no onboarding or permission prompt required. Count taps through the first actual cue, not a loading screen. Only show immediately eligible options on this path. If none match, offer to clear filters or read related entries; never silently substitute a restricted variant.

**Explore** includes reference-only pages. Keep lineage (Hatha yoga, Western occult, Eastern Christian, Tibetan Buddhist) separate from setting (clinical study, modern teaching). Hide empty categories. Intention terms such as calm, focus, energy, sleep, altered state and devotion describe a visitor's interests. On results, identify the basis of each association: traditional account, specific study finding or editorial selection. Never turn a devotional aim into a clinical outcome.

Search names, aliases, authors, texts and transliterations locally. Case-fold and strip combining marks for matching, preserving display text: `pranayama` finds `prāṇāyāma`. Combine selections within a filter by OR, across filters by AND. Include evidence, guidance availability, mechanics (holds, nostrils, humming, fast breathing) and duration (under 5, 5–10 inclusive, over 10 minutes). Duration filters match actual available variants, never an invented duration for an untimed text. Put mobile filters in a sheet; leave removable chips and **Clear all** visible. Encode public filters and comparison IDs in query strings on real pages. Back restores the selection and reading position. Ignore unknown keys; URLs never authorize guidance.

### A page in miniature

> **Alternate-nostril breathing** · Hatha yoga
>
> **Guided adaptation** · Retention omitted. We chose the timing.
>
> **Begin** · Settings · Compare
>
> **What changed?** The instruction in the *Haṭha Yoga Pradīpikā* includes retention. This adaptation leaves it out. [II.7–10]
>
> **In context** · Traditional account · Research findings · Further reading

This is example copy for an approved adaptation, not approval. Show material changes **above** Begin. Until approval, replace the player and settings with a short explanation and a link to the source. A reference opens an accessible sheet with the exact passage locator, edition and external link. Closing it restores focus and scroll position.

### Compare without implying descent

Place two static rhythm diagrams above aligned rows for sequence, route, proportions, actual timing, stated purpose, source, adaptations and findings. On a narrow screen keep both names pinned above each pair of values. Label unknowns explicitly. No automatic playback, even for guided entries.

For box breathing and the Fourfold Breath, ask two independent questions: *Do these versions divide a cycle into four equal parts?* and *Is there evidence of transmission?* The first can be computed after source review. The second needs a historical citation. Without one, print **No historical link established here**.

Compare ordered actions, distinguishing holds after inhalation from holds after exhalation. Normalize known durations by cycle length; equal proportions yield **Same rhythm**, not necessarily the same pace. Label route and sound differences separately. With incomplete timing, show **Similar mechanics** only when the named feature matches. Never fill gaps with editorial defaults to compare source texts. Curate and cite historical variant, documented influence, modern adaptation, shared source and studied-as links separately.

## Editorial model

| Record | Owns | Must not imply |
| --- | --- | --- |
| `Technique` | Stable ID, names, aliases, lineage, setting, history, intentions and relationships | A universal prescription or efficacy rating |
| `Prescription` | What one edition or paper instructs, its aims, omissions and precise source references | That we recommend or can execute it |
| `Practice` | A versioned interpretation, settings, timeline, adaptation notes and review decision | That the original author supplied our defaults |
| `Finding` | One outcome for a specified intervention, population and comparison | That a related adaptation shares the result |

One technique can have several prescriptions and each prescription zero or more practices. A study can have several findings. Link the tested intervention to a prescription; mark differences from the displayed practice. Allow a source without usable timing. Never compile historical prose directly into a session.

Author one Markdown file per technique with typed front matter for its prescriptions and practice variants. Reuse shared reference and study records by ID. Adding a technique using known actions needs no component code. New actions require a renderer, accessible alternative and review before use.

### Where did the numbers come from?

Track sequence, each phase duration, repetitions, session duration and calibration independently. Store `value`, `basis` (`source`, `study`, `site-default` or `unspecified`) and either a precise reference or an editorial explanation. `unspecified` has no value. Keep omissions and changes in a separate list. Preserve the original alongside the adaptation.

Example editorial record, deliberately not an executable timeline:

```yaml
prescription: liber-e-iv-1
sequence: { basis: source, ref: 'liber-e#IV.1' }
sourceDuration: { value: 1, unit: hour, basis: source, ref: 'liber-e#IV.1' }
proposedDuration: { value: 5, unit: minute, basis: site-default, reason: 'Shortened for the prototype' }
guidance: reference-only
```

[*Liber E*, IV.1](https://hermetic.com/crowley/libers/lib9#iv-pranayama-regularisation-of-the-breathing) specifies an hour. The five-minute example is ours. If a study uses individualized timing, preserve the calibration rule, its units and any uncovered intervals. Do not silently interpolate or ask users to perform a maximal test. A fixed alternative is a separate adaptation.

### Reading and evidence rules

Read the full relevant primary source before publication. Record author, work, edition, translator where applicable, chapter and verse or section; for papers include DOI and a methods, table or results locator. Use secondary sources for background. Quote only where rights allow; otherwise paraphrase and link. Distinguish quoted text, translation and editorial interpretation visually and in accessible labels.

Separate **what the source instructs**, **what the tradition claims**, **what we changed** and **what research measured**. Each finding names intervention, sample size, population, comparator or absence of one, duration, outcome, result, uncertainty, limitations and reference. Preserve exploratory status. Derive filters from findings rather than choosing a winning badge:

- **Advantage observed** and **No clear advantage** name the outcome and comparator. Improvement within both groups does not establish superiority. A null result does not establish equivalence.
- **Uncontrolled observation** describes what was measured without causal language.
- **Traditional account** is a source category, independent of trials. **Not yet assessed** describes our coverage, never the absence of research. Show conflicting comparable findings together as **Mixed findings**, retaining the individual results.

### Read in Guru

Put **Read in Guru** beside the relevant passage, not in the player. For *Liber E*, look for the broader context of Crowley’s training instructions. For the *Pradīpikā*, let the reader discover how the chapter frames restraint and effort. If Guru carries another edition, label it **Related reading** and name the difference. A parallel in another tradition is a lead, not evidence of influence.

**Example of related reading:** [Patañjali, *Yoga Sūtras* II.49, translated by Charles Johnston](https://guru-ai.org/read/hinduism/yoga-sutras-book-02/049). The passage discusses regulation of incoming and outgoing breath. It does not supply the alternate-nostril sequence above. Distinguish the translator’s commentary from the sūtra and do not present its medical claims as evidence.

Store a curated `guruLinks[]` of public reader URLs, labels, relationships and local reference IDs. Prefer a verified passage at `https://guru-ai.org/read/{tradition}/{textId}/{NNN}`. Keep the exact zero-padded chunk number from the reader, never a verse number guessed from the citation. A verified work or concept page may be offered as background. Never link private chat sessions.

Before publishing, open each link signed out and verify the title, passage and relationship. Omit unverified links. Test that Back returns to the same note and that offline readers still have the bibliography, permitted excerpts and explanation. No live API, embedded reader, session data or Guru login is required for Breathmark.

## Catalog

These are leads from the proposal, not audited citations or clinical clearances. **Candidate** means consider a specific adaptation for guidance after review. **Read** means publish the article only once adequately sourced. Neither permits playback today.

| Entry | Context and source lead | First edition | Editorial question |
| --- | --- | --- | --- |
| Cyclic sighing | Clinical · Balban et al. 2023 | Candidate | Which parts of the double inhale did the study time? |
| Coherent breathing | Clinical · Fincham et al. 2023 | Candidate | What changed relative to the comparison group? |
| Alternate-nostril breathing | Hatha yoga · Pradīpikā II.7–10 | Candidate | Disclose omitted retention and editorial counts. |
| Bhramari | Hatha yoga · Pradīpikā II.68 | Candidate | Which sounds belong to the text versus the adaptation? |
| Box breathing | Clinical · Balban et al. 2023 | Read | Check calibration and both holds. |
| Fourfold Breath | Western occult · Open Source Order of the Golden Dawn | Read | Obtain the full text before making the rhythm comparison. |
| Liber E pranayama | Western occult · Liber E IV | Read | Distinguish levels, duration and strain warnings. |
| Ujjayi | Hatha yoga · Pradīpikā II.51–53 | Read | Distinguish airway route and sound from modern variants. |
| Sitali | Hatha yoga · Pradīpikā II.57–58 | Read | Identify changes to the source sequence. |
| Cyclic hyperventilation with retention | Clinical · Balban et al. 2023 | Read | Report study conditions without offering a timer. |
| Hesychast prayer | Eastern Christian · Kyriacou 2025 on Gregory of Sinai | Read | Locate the primary passage; preserve the purpose of prayer. |
| G-tummo vase breathing | Tibetan Buddhist · Kozhevnikov et al. 2013 | Read | Separate physiological measurements from traditional instruction. |

Later research leads: bhastrika, surya bhedana, Ramacharaka’s rhythmic breath, 4-7-8, Buteyko, ānāpānasati, Sufi dhikr, Taoist embryonic breathing and Holotropic Breathwork. Do not publish empty traditions to suggest wider coverage.

## Guidance policy

Keep publication (`draft → reviewed → published`), guidance (`reference-only`, `guided`, future `restricted`) and safety review (`pending`, `approved`, `reassess`) independent. The default is draft, reference-only and pending. Require a qualified clinician familiar with respiratory physiology to review the exact protocol, permitted settings, warnings and interruption behaviour. Seek tradition-specific review for fidelity. Trial exclusions are not a medical clearance checklist.

```text
canStart(article, variant, settings):
    require article.published and variant.guidance == guided
    require variant.review == approved and reviewedRevision == currentRevision
    require settings in reviewedCombinations and timeline validates
    otherwise return unavailable with reason
```

Run this check at build and again on Begin, restart and restoration of preferences. Exclude non-playable timelines from public player data. A change to pace, holds, route, duration, adaptations or safety policy outside the approved revision requires reassessment. No arbitrary sliders, level unlocking or URL overrides. Fast breathing, retention and advanced prescriptions remain outside first-edition guidance, even if a saved preference requests them.

Every start shows a brief setting reminder and permission to stop: **Stop if dizzy or uncomfortable. Return to normal breathing.** Never guide while driving or in water. Future restricted guidance would require a separate decision, clinician-reviewed eligibility and a fresh environment check each time. Declining leaves the article accessible. Do not collect health answers or persist clearance.

## The instrument

The library uses editorial type, restrained colour and small rhythm diagrams. The player is a dark, uncluttered screen with a single SVG figure, stable phase name, remaining time, next action, Pause and an always visible thumb-reachable **Stop**. No tap to reveal Stop. No reward for finishing.

Compile preparation, repeated sequences, optional recovery and completion into a bounded plan. Each phase separates action, duration, route, relative visual expansion and sound. Optional physical, attention or phrase cues need explicit text equivalents. Validate positive finite durations, bounded repeats and supported transitions. Expansion illustrates pace, never measured lung volume or a command to reach capacity.

- Grow on inhale, twice for a double inhale, rest during a pause and shrink on exhale. An outer ring shows phase time. Label left/right in words as well as highlighting a side.
- Use distinct rising, sustained and falling tones. Provide spoken side/action cues where pitch alone is ambiguous. Offer a preview. Vibration is optional and never the only cue.
- Reduced motion uses static text and discrete progress instead of scaling. Announce changes, not countdown ticks. Support keyboard controls, screen readers, large text and a high-contrast night mode.
- Future rapid sequences would need a counter rather than flickering seconds. Untimed holds and rapid modes are not v1 player actions. A future **End phase** must never overlap Stop.

### Time and interruptions

The engine takes a monotonic clock. Compute the current phase from absolute elapsed time, not accumulated timer ticks. Map cue deadlines to the audio clock after the Begin gesture. Schedule only upcoming cues; invalidate the session token and cancel queued output whenever leaving Running. A late frame renders the current state, never a burst of missed cues. A missed whole phase interrupts guidance.

| Event | Result |
| --- | --- |
| Begin from Ready | Recheck eligibility, initialize selected cues, request wake lock, start at the first phase. On cue failure offer an explicit visual-only start or cancel. |
| Pause, hidden page, screen lock, call or selected audio suspended | Cancel cues, release wake lock and show ordinary breathing. Returning to foreground stays paused. |
| Restart from Paused | Explicit gesture only. Revalidate, reacquire resources and restart from preparation, never the middle of a phase. |
| Stop from any player state | Cancel pending startup and all output immediately. Return to ordinary breathing with no confirmation or restart prompt. |
| Deadline reached | End guidance, release resources and return to ordinary breathing. Ignore late callbacks. |

For a time budget, start only complete cycles that fit. Leave the remainder unguided and label it before Begin. A synthetic 300-second test with 16-second cycles yields 18 cycles and 12 seconds of ordinary breathing. For a prescribed round count, show its computed duration instead. Never report an adjusted schedule as the exact study protocol.

## Web architecture

Astro and TypeScript generate static HTML, compact search data, diagrams and validated player plans. Keep the engine independent of the DOM, network and audio hardware. Use browser adapters for time, audio, vibration, wake lock, storage and lifecycle events. Hydrate only interactive controls. A failed script leaves readable articles and disabled player controls.

Build failure cases: duplicate IDs, broken references, missing locators or provenance, unknown labels, unsupported playable phases, unsafe setting combinations and stale approval on a guided variant. Report file, field and reason. Do not deploy on failure.

The existing Pages site serves the repository root. Before switching to an Actions deployment, test the generated output under `/breathing/`, including nested articles, icons, manifest, worker scope and direct query links. Publish only built output from an authorized release, never `dev` by default. Keep the previous known-good deployment available for rollback. Use local fonts and audio, hashed assets and a compatible meta CSP.

Cache a complete version of articles, bibliographies, search, diagrams, player and local assets. Show **Available offline** only after successful installation. Resolve filter queries to cached HTML without losing the query. Keep the previous complete version on partial failure; activate updates between sessions. Delete only this project's obsolete caches. If storage is denied or evicted, explain the loss of offline availability and keep online use possible. No analytics or server-side profiles. Same-origin prefixes avoid collisions, not access by other projects.

## Phone editions

Start with an installable web app. For App Store and Google Play distribution, prototype a thin native shell such as Capacitor before considering a separate UI. Bundle the generated library and cues with the binary so the first launch works in airplane mode without a service worker. Share the TypeScript engine, article IDs, approved configurations and test fixtures. Only platform adapters handle files, audio focus, haptics, screen wake, accessibility and incoming links. A shared link opens an article, never a running session.

Before choosing the shell, test the player on physical iOS and Android devices. Interrupt a session with a call: audio and haptics must cease, no queued cue may fire on return, and the only choices are **Restart** from preparation or **Stop**. After process termination, reopen idle. Verify offline first launch, screen reader navigation, version upgrades and stale favourites. Keep background guidance out of scope. Require platform privacy disclosures, rights checks for bundled editions, signing and store review before distribution.

## Configuration reference

| Key | Default | Allowed values and scope |
| --- | --- | --- |
| `base` | `/breathing/` | Build-time project path; use a separate asset resolver in packaged apps |
| `storagePrefix` | `breathing:` | Fixed prefix for local keys and cache names; version separately |
| `pace`, `duration` | Reviewed variant defaults | Only approved combinations, selected before Begin; no global timing fallback |
| `sound`, `vibration` | On, off respectively | Boolean preferences; never require vibration |
| `motion` | System | System or reduced; never override a system reduction |
| `favourites` | Empty | Local list of published IDs; discard stale IDs |
| `restrictedEnabled` | False | Fixed false in v1; not a user setting |

## Release plan

| Stage | Exit test |
| --- | --- |
| 1. Model and policy | Encode a study, an adapted text and a reference-only text. Missing citations and stale approvals fail the build. An unapproved deep link cannot start. |
| 2. Instrument | Test synthetic timelines with a fake clock. On real iPhone and Android devices follow a reviewed ten-minute session eyes closed, check screen wake where supported and exercise interruptions, unavailable wake lock, reduced motion and Stop during startup. |
| 3. Scholarship | Review a clinical, occult, Hatha and contemplative page. Trace every change to a source or editor; compare two versions without inventing lineage. |
| 4. Web edition | Audit the catalog, holding back incomplete entries. Demonstrate three taps to first cue, diacritic search, shared filters, keyboard and screen reader navigation. Cold-reopen offline after install and complete a session. Test failed cache updates and isolation from another Pages project. |
| 5. Further guidance | Separate clinical and editorial decisions for each new configuration. No release date or catalog count overrides review. |

## Open questions

- **Q1 · Open:** Who signs clinical reviews, and what review expiry or offline withdrawal policy should apply? An offline copy cannot receive an immediate recall.
- **Q2 · Open:** Which editions, translators and rights support the first articles? Hold back claims whose only support is an excerpt.
- **Q3 · Deferred:** Check name availability before committing to store branding or a domain. Keep the independent project address and plan a link from Psy.
