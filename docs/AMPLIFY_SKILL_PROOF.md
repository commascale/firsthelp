# AWS Agent Toolkit — `aws-amplify` Skill Installation Proof

Captured on **2026-12-25** during Step 1 (Environment & Eligibility Setup) for the **AWS Builder Center "Amplify Your Ideas" Hackathon** (`#social-good`).

## Environment Verification

```text
$ aws --version
aws-cli/2.44.8 Python/3.15.3 Darwin/27.2.0 source/arm64
```

## Skill Installation Output

```text
$ aws agent-toolkit add-skill --skill-name aws-amplify
  Installed aws-amplify (v3) to Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf) — ~/.agents/skills.
  Installed aws-amplify (v3) to Claude Code — ~/.claude/skills.
  Installed aws-amplify (v3) to Cursor — ~/.cursor/skills.
```

## Installed Skills Verification

```json
$ aws agent-toolkit list-installed-skills
{
    "skills": [
        {
            "agent": "Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf)",
            "name": "aws-amplify",
            "path": "/Users/admin/.agents/skills/aws-amplify/SKILL.md"
        },
        {
            "agent": "Claude Code",
            "name": "aws-amplify",
            "path": "/Users/admin/.claude/skills/aws-amplify/SKILL.md"
        },
        {
            "agent": "Cursor",
            "name": "aws-amplify",
            "path": "/Users/admin/.cursor/skills/aws-amplify/SKILL.md"
        }
    ]
}
```
