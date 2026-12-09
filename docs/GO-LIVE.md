# Go-live checklist

Complete these items with the repository owner and deployment team before production use.

## Repository and credentials

- [ ] Make the GitHub repository private.
- [ ] Rotate `JWT_SECRET` and `EMAIL_PASS` in the production secret store.
- [ ] Change the initial administrator password and verify the new credential works.
- [ ] Decide whether to rewrite Git history to remove the old secret. **Repository owner approval is required** before any history rewrite; coordinate the impact with everyone who has a clone.

## Hosting and product decisions

- [ ] Set `CORS_ORIGINS` to the real PO Builder and Inventory browser hosts.
- [ ] Configure HTTPS through a reverse proxy and verify certificate renewal.
- [ ] Confirm the PO counter scope with the team.
- [ ] Decide whether the approval flow is required and document the decision.
- [ ] Decide when and how to retire the old PO Sync.
- [ ] Decide whether bank details should appear on purchase orders (yes/no).
- [ ] Decide how unregistered suppliers should be handled.

## Release and operations

- [ ] Merge the phase branches into `main` in order (1 → 6E), using a pull request for each phase branch.
- [ ] Take the first production backup and test-restore it in a separate environment.
- [ ] Smoke test the application on the real server, including login, PO creation, attachments, GRN/Inventory flow, email configuration, and the health endpoint.
