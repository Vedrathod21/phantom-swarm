# Contributing Guidelines

Thank you for your interest in contributing to **Phantom Swarm (Cloud Dynasty)**!

## How to Contribute

1. Fork the repository.
2. Clone your fork.
3. Create a new branch.
4. Make your changes.
5. Test your changes.
6. Commit your changes.
7. Open a Pull Request.

## Code Guidelines

- Write clean and readable code.
- Follow existing coding conventions (TypeScript, modular React components, Tailwind CSS, Cloud Dynasty design tokens).
- Add comments where necessary.
- Update documentation (`README.md`, `FAQ.md`, etc.) when needed.
- Never hardcode secrets or claim simulated features are hardware-validated.
- Test before submitting changes:
  - `npm test` (automated unit & integration tests)
  - `npm run lint` (`tsc --noEmit`)
  - `npm run build` (production Vite bundle + type-check)

## Reporting Issues

Use GitHub Issues and the [Bug Report Template](./.github/ISSUE_TEMPLATE/bug_report.md) to report bugs or suggest features.

Thank you for helping improve this project!
