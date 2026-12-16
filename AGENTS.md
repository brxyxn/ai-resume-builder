# Milestone workflow

After each milestone, run the relevant checks, commit the changes, push
the milestone branch and open a pull request against the repository's
default branch. If a PR already exists for that milestone, update it.
Share the PR link and test results with the owner. Leave merging to the owner.
Use Conventional Commits for every new PR title. Write a lowercase type,
an optional scope, and a concise description, for example
`feat(web): render daily news stories` or `docs: explain AWS deployment`.

CI uses GitHub-hosted Ubuntu. The owner manages CD. Tell them when a deployable artifact
is ready, what it needs in AWS, how to verify it and what remains untested.
Explain deployment decisions in terms a new AWS user can follow.
