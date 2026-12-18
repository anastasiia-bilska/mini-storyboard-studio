---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-024: A private repository on `anastasiia-bilska` during the work, public at submission

## Context and Problem Statement

The assignment allows submitting "a GitHub repo — public or with access for our team". Commits and pushes are made only from the personal account `anastasiia-bilska`. The reviewers' GitHub logins are unknown.

## Decision Drivers

- No extra back-and-forth with the contact.
- Do not show unfinished work to everyone for three days.
- The reviewer must be able to open the link without extra steps.

## Considered Options

1. **Private during the work, public at submission.**
2. **Public from the first commit.** Unfinished work is open to everyone.
3. **Private with access for the team.** Needs the reviewers' logins, which means one more message and waiting for a reply; a new reviewer would be left without access.

## Decision Outcome

**Chosen option: 1.** It costs nothing and needs no back-and-forth.

- The repository is created as private on `anastasiia-bilska`.
- Before the first commit and before every push we check two things:
  - the Git author (`git config user.name` / `user.email`);
  - the actual authenticated account (`gh auth status` or the remote URL).

  If this cannot be determined unambiguously, we stop.
- The submission checklist includes:
  - make the repository public;
  - check that the link opens in an incognito window;
  - check that the history has no `.env` and no keys;
  - only after that, send the message (ADR-023).

## Consequences

- Good: no logins and no back-and-forth; nobody sees the work before submission.
- Bad: if we forget to make the repository public, the reviewer gets a 404; the checklist item covers this.
- Revisit when: the contact asks for access before submission or names specific logins.

## More Information

- ADR-023; Git rules in the working notes (not in the repository); the assignment, section "What to submit".
