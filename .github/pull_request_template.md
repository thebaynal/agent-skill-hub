## Summary
Briefly describe what this PR changes and why.

## Checklist
- [ ] `npm run check` passes (`typecheck`, `build`, and `vitest`)
- [ ] No untrusted remote scripts are executed during indexing, auditing, or tests
- [ ] Filesystem tests run strictly inside temporary directories (`os.tmpdir()`)
- [ ] UI changes use OKLCH tokens from `web/src/index.css` (no inline hexes or stock swatches)
