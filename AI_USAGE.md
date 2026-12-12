# AI Usage & Collaboration Documentation

## Tools & Models Used
- **ChatGPT**: Used for initial planning, architecture review, and code review.
- **Antigravity (Gemini 4 Hydrogen Medium)**: Used for AI-assisted implementation, test authoring (strict Red-Green-Refactor), and verification.

## Git Co-Authorship Transparency
- **Limitation**: Neither Antigravity nor Gemini 4 Hydrogen Medium provides a verified `noreply` Git co-author email address in this environment.
- **Approach**: Rather than inventing an unverified email address, AI-assisted commits will not include fabricated `Co-authored-by` email trailers. Instead, AI assistance is documented transparently here and can be noted in commit messages using an explicit `AI-Assisted-By: Antigravity (Gemini 4 Hydrogen Medium)` trailer (unless a verified email is provided later).

## Verification & Human Oversight
- All architectural decisions, schema constraints, and security rules were reviewed and approved by the human developer prior to implementation.
- All code is developed incrementally using Red-Green-Refactor TDD and verified via automated tests and type checks.
