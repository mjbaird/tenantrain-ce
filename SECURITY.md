# Security

Please report security problems privately, by email to **michael@functionforward.com**, rather than as a GitHub issue.
Include what you found, how to reproduce it, and what an attacker could do with it. You'll get an answer within a few
working days.

TenantRain CE runs entirely inside your Microsoft 365 tenant: it has no servers and collects no telemetry. Things worth
reporting include:

- message content that can run script in the web part or Copilot component (message bodies are sanitized)
- the script granting more access than documented (the scheduled sync should only need Graph's
  `ServiceMessage.Read.All`, and Write on its one data file through `Files.SelectedOperations.Selected`)
- anything that could expose Message Center data beyond the site's readers
