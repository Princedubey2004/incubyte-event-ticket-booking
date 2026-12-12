# AI Usage & Collaboration Documentation

## Tools & Models Used
- **ChatGPT**: Used for initial planning, architecture review, and code review.
- **Antigravity (Gemini 4 Hydrogen Medium)**: Used for AI-assisted implementation, strict Red-Green-Refactor TDD test authoring, and verification.

## Git Co-Authorship Transparency
- **Limitation**: Neither Antigravity nor Gemini 4 Hydrogen Medium provides a verified `noreply` Git co-author email address in this environment.
- **Approach**: Rather than inventing an unverified email address or substituting an unapproved trailer, AI-assisted commits omit `Co-authored-by` email trailers, and this limitation is documented transparently here.

## Conversation History Preservation
- Unmodified AI conversation exports are stored in `prompts/chatgpt/` and `prompts/antigravity/` (see `prompts/README.md`).

## Verification & Human Oversight
- All architectural decisions, schema constraints, and security rules were reviewed and approved by the human developer prior to implementation.
- All backend and frontend features were developed incrementally using Red-Green-Refactor TDD and verified via automated tests, typechecks, and browser checks.
