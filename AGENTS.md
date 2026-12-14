# Agent instructions

Read `CLAUDE.md` first; it is the full set of project rules for any coding agent.

## Sonar learning capture (mandatory)

Any pull request or commit that materially changes Sonar's research behavior, response quality, analytical methodology, dataset selection, evidence retrieval, chart selection or response composition must include a corresponding learning artifact and regression evaluation, or an explicit documented explanation of why no learning event is applicable.

- Artifact: `npm run learning:new -- <id>`, write the generalised lessons and benchmark cases, then `npm run learning:compile` and commit the artifact, benchmark, evaluation and regenerated snapshot together.
- No learning event applies: add the commit trailer `Sonar-Learning: n/a <reason>`.
- CI runs `npm run learning:check` and `npm run learning:policy`.
- Private user, organisation, council or credential data never goes into an artifact. Unreviewed corrections are never promoted. Nothing here retrains a model.

Details: `sonar-learning/README.md`, `docs/sonar/learning/SCLE_ARCHITECTURE.md`.
