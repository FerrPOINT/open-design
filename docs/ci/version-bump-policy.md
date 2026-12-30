# Version bump after a stable release

Open a GitHub pull request for the next patch version after an established stable release. Keep all synchronized workspace manifests in the same commit and limit the change to their top-level version values. Review the complete diff through the repository’s normal code-owner process.

Run the workspace validation in [Forge](https://github.com/FerrPOINT/services-base/blob/main/docs/CI_CONVENTION.md) for the exact PR head and record the result. Recheck the head and base before any authorized merge. Investigate test failures before retrying confirmed infrastructure failures. Keep the public release evidence with the corresponding stable artifact.
