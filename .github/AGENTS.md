# Retained build and release helpers

This PDLC fork does not use GitHub Actions. Workflows and composite Actions are
removed; do not regenerate or restore them. No Actions dependency updates.

Some scripts and declarative inputs here are consumed by standalone packaging,
release and local checks. Preserve those contracts and their hermetic tests.
Use the existing package and tool commands for verification. [Forge](https://github.com/FerrPOINT/services-base/blob/main/docs/CI_CONVENTION.md) owns CI/CD on the exact source SHA. Preserve security, data, release and user-facing checks.
