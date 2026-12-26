// Trust only direct executions of the two named workflows, never forks or PR jobs.
export function allowScanner(c: Record<string, unknown>) {
  if (
    c.repository_owner_id !== "231892732" ||
    c.ref !== "refs/heads/main" ||
    c.runner_environment !== "github-hosted"
  )
    return false;
  const manual = c.event_name === "workflow_dispatch";
  if (c.repository_id === "1512056701")
    return (
      manual &&
      c.repository_visibility === "private" &&
      c.workflow_ref ===
        "EnderKiss/deskflow-scanner/.github/workflows/scan.yml@refs/heads/main"
    );
  return (
    c.repository_id === "1511181311" &&
    c.repository_visibility === "public" &&
    (manual || c.event_name === "schedule") &&
    c.workflow_ref ===
      "EnderKiss/engineering-lab/.github/workflows/deskflow-scan.yml@refs/heads/main"
  );
}
