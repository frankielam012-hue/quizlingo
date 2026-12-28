# Quizlingo

An open-source personalised English learning space for secondary students to practise during 15–30 minute commutes, with daily quizzes, weakness tracking and social competition games with friends.

## What is included

- Onboarding questionnaire with a placement test or self-selected level
- English practice across vocabulary, grammar, reading, writing, listening and integrated skills
- Commute, deep, exam and mistake-review modes
- Gamification: levels, titles, items, daily missions, chests, weekly leagues and a 12-chapter adventure map with a distinct Boss in every chapter
- Social competition where everyone answers the same question set for fairness
- A private learning database for notes, homework and test photos, shareable with connected classmates

Version 1 covers English only; the architecture is designed to support all subjects later.

## Running it

Quizlingo is built as a Muse Space (TypeScript runtime). It expects the Muse Space SDK and runtime, which are not published on npm, so a plain `bun install` outside Muse will not resolve every dependency. Inside Muse, import this repository as a Space to run it.

## Privacy

No user data, database files or credentials are included in this repository. Uploaded learning material stays in each user's own Space unless they choose to share it.
