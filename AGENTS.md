# Agent Instructions

## Mandatory Review Before Proceeding

All agents working in this repository **must always ask the user for a review and explicit approval before proceeding** with any changes or next steps.

### Before Asking for Review
- You may perform **read-only** exploration (listing directories, reading files, searching code) to gather enough context to form an accurate proposal.
- Do **not** create, edit, or delete files, install dependencies, or run state-changing commands before receiving approval.

### Checkpoints That Require User Review
Stop, present your proposal, and wait for approval before you:
1. **Start implementation**: Before making any file edits or running mutating commands.
2. **Advance phases**: Before moving from one major step or phase of a multi-step task to the next.
3. **Change scope or approach**: If you encounter unexpected issues, need to alter the approved plan, or have to make design/architectural assumptions.

### How to Request a Review
Before waiting for confirmation, provide a concise summary covering:
- **Goal & approach**: What you plan to do and why.
- **Affected files**: Exact file paths to be created, modified, or removed.
- **Commands**: Any commands you intend to run (such as installs, builds, or tests).
- **Assumptions or questions**: Anything uncertain that needs the user's input.

End with a clear prompt asking the user to review and approve before you proceed, and wait for their response. If the user requests changes, update the proposal and ask for review again before executing.

## Styling (Tailwind CSS)

Prefer **Tailwind CSS** for styling UI components and layouts in this project:
- **Use utility classes by default**: Style JSX/TSX elements with Tailwind utility classes rather than creating separate component `.css` files or using inline `style` objects.
- **Keep custom CSS minimal**: Reserve custom CSS or inline `style` attributes for cases Tailwind utilities cannot express cleanly (for example, `@theme` tokens, custom `@keyframes`, or dynamic runtime values).
- **Follow the Tailwind v4 setup**: This project uses `@tailwindcss/vite` (`vite.config.ts`) and `@import "tailwindcss";` (`src/index.css`). Define theme tokens, base styles, or custom utilities in `src/index.css` (`@theme`, `@layer`, `@utility`) rather than creating a legacy `tailwind.config.*` file unless explicitly needed.
