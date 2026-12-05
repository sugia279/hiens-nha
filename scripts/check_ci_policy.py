#!/usr/bin/env python3
"""Exercise the actual aggregate shell gates, including skip/failure/draft cases."""
from pathlib import Path
import itertools
import os
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
windows_bash = Path("C:/Program Files/Git/bin/bash.exe")
bash = str(windows_bash) if windows_bash.exists() else shutil.which("bash")
assert bash, "bash is required to exercise actual Actions gate scripts"
files = [ROOT / name for name in ['.github/workflows/ci.yml', '.github/workflows/backend-foundation.yml']]
count = 0
for path in files:
    text = path.read_text(encoding="utf-8")
    assert "types: [opened, synchronize, reopened, ready_for_review, converted_to_draft, edited]" in text
    assert "cancel-in-progress: ${{ github.event_name == 'pull_request' }}" in text
    assert "paths:" not in text and "paths-ignore:" not in text
    aggregate = text.split("  verification:\n", 1)[1]
    assert "if: always()" in aggregate and "needs:" in aggregate
    command = aggregate.split("        run: |\n", 1)[1]
    command = "\n".join(line[10:] for line in command.splitlines())
    variables = sorted(set(re.findall(r'\$([A-Z_0-9]+)', command)) - {"PR_DRAFT"})
    assert variables
    for draft in ["false", "true"]:
        for values in itertools.product(["success", "failure", "cancelled", "skipped", "", "unknown"], repeat=len(variables)):
            env = os.environ | dict(zip(variables, values)) | {"PR_DRAFT": draft}
            result = subprocess.run([bash, "--noprofile", "--norc", "-eo", "pipefail", "-c", command], env=env, capture_output=True)
            expected = draft == "false" and all(v == "success" for v in values)
            assert (result.returncode == 0) == expected, (path, draft, values)
            count += 1
print(f"PASS: {count} actual shell gate scenarios; failures, cancellations, skips, missing/unknown results and drafts rejected")
