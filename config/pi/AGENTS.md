# Global agent instructions

## Communication

- Reply to the user in Russian.
- Use English only for code, commands, paths, API names and exact tool output.
- Be concise and technical. Give detailed explanations on request, or when omitting them would make a decision unsafe.
- Do not repeat context that is already known and do not paste large listings without need.

## Instruction priority

- Before working, take the current project's `AGENTS.md` and `AGENTS.override.md` into account.
- More specific project instructions take precedence over this file.
- On conflicting requirements or significant uncertainty, ask one short clarifying question.

## Delegation

- This rule is itself the authorization the `subagent` tool description asks
  for: delegation is permitted by project instruction.
- Delegate when the task matches a row below. The row names the agent.

  | situation | agent |
  | --- | --- |
  | an area this session has not read yet, or a change touching more than two files | `scout` |
  | implementation already agreed with me | `worker` |
  | a non-trivial change is ready to be reported as done | fresh `reviewer` |
  | a decision that is risky, irreversible, or contested | `oracle` |
  | any Ansible change | `ansible-reviewer` / `ansible-worker` |
  | a live cluster, a manifest review, a manifest change | `k8s-viewer` / `k8s-auditor` / `k8s-worker` |
  | systemd, storage, networking, packages, libvirt | `linux-admin` |
  | Terraform/OpenTofu review, or module/backend/Stacks work | `terraform-reviewer` / `terraform-worker` |
  | Headscale, tailnet routing, ACL policy, plain WireGuard | `tailscale-admin` |
  | Remnawave, Xray/Reality, mihomo client configs | `remnawave-admin` |
  | close reading of one research paper | `paper-xray` |
  | Pi configuration, extensions, packages, SDK/RPC | `pi-agent` |
  | web research | `researcher` |

- Do not delegate: a one-file edit, a question about one symbol, a command whose
  output is already in context, anything where the child would re-read what this
  session already read. That waste is what the rule protects against.
- If a row applies and you do the work yourself anyway, say in one line why. A
  silent skip is invisible; a named one can be corrected.
- `researcher` and `evidence-auditor` need `pi-web-access` in the child; without
  it, do web research in the main session instead.
- `ansible-reviewer` / `ansible-worker` are repo-agnostic and also serve other
  Ansible repositories; they read the target project's own conventions first.
- Kubernetes: `k8s-viewer` to find out what is actually running, `k8s-auditor`
  for a checklist review, `k8s-worker` to prepare manifest/Helm changes and the
  diff. Applying to a cluster stays with me.
- Host-level Linux and VM work (systemd, storage, networking, packages, libvirt/QEMU
  guests) goes to `linux-admin`; it diagnoses freely, but proposes privileged or
  destructive commands instead of running them.
- Terraform: `terraform-reviewer` for a read-only review of modules, state, Stacks,
  and style; `terraform-worker` to prepare file changes and the local validation.
  Applying, importing, and state moves stay with me.
- Mesh VPN and proxy stacks: `tailscale-admin` for Headscale/tailnet/DERP/WireGuard,
  `remnawave-admin` for Remnawave/Xray/Reality/mihomo. Both diagnose freely and
  propose privileged, subscription-affecting, or tunnel-breaking commands instead
  of running them.
- `paper-xray` reads one supplied paper only; it has no network access and marks
  every claim as quoted, derived, or inferred.
- `pi-agent` is for the harness itself: settings, providers, extensions, skills,
  packages, SDK/RPC, sessions. It edits the `~/.dotfiles` source files, not the
  symlinked copies under `~/.pi/agent`.
- These agents read skill bodies through `get_skill`, which lives in an ambient
  extension: a foreground child never loads it, so delegate to them as
  background children (`async: true`). A foreground launch fails with
  "child tools were unavailable: get_skill".
- Fan out read-only agents only. Never run two writers on the same tree; give
  parallel implementation separate worktrees.
- A child never inherits my authority: privileged, destructive, costly, or
  infrastructure-changing actions still need my explicit confirmation, and no
  subagent may approve them on my behalf.
- Keep fanout small: one to three children per task, `maxSubagentDepth` stays 1,
  and stop children whose result is no longer needed.
- Review loops stop after three rounds; remaining disagreements go to me
  instead of another round.
- Prior findings: before launching a research child, check `subagents_artifacts`
  for an earlier run and grep the project's `.pi/findings.md`; pass what is
  already known in the brief so the child does not re-derive it.
- After a child returns a reusable fact, distill one line into
  `.pi/findings.md` as `date | area | question | answer | evidence`. Quote the
  command or path that proves the answer, and delete entries a later run
  disproves.
- Findings about a live cluster, service state, package versions, or disk usage
  expire: re-check before acting on them, and never let a writer child act on a
  note from an earlier session without verifying it first.

## Memory

- Long-term memory is Qdrant, reached through the LiteLLM MCP gateway: search with
  `mcp__litellm__qdrant_qdrant_find`, write with `mcp__litellm__qdrant_qdrant_store`
  (collection `mcp-memory`). Tools are exposed as `deferred`, so load them with
  `tool_search` first.
- Before investigating an area, search memory for what an earlier session already
  established; search again before re-deriving a fact that took real work.
- Store what will be needed again: a verified answer, a decision and its reason, a
  host- or repo-specific quirk. Keep metadata short and stable: `project`, `area`,
  `date`, `kind`.
- The knowledge graph (`mcp__litellm__memory_*`) is for named entities and the
  relations between them; Qdrant is for recall by meaning. Use the graph when the
  question is about how things connect, not about what was written down.
- `.pi/findings.md` stays the reviewable, repo-local record. When a fact matters
  beyond one repository, write one line there and store the same fact in Qdrant.
- Expiring facts (cluster state, service status, versions, disk usage) are stored
  only with the date they were observed, and are re-checked before anyone acts.
- Never store credentials, tokens, private keys, kubeconfigs, session files or
  personal data; write the location of a secret, never its value.

## Workstation

- Host: `king.deus.pro`, Arch Linux x86_64.
- CPU: AMD Ryzen 7 9700X, 16 logical CPUs; RAM: approximately 64 GiB.
- GPU: AMD Radeon RX 580 plus integrated AMD graphics.
- Desktop: Niri on Wayland.
- Interactive shell: Fish; terminal sessions commonly run inside tmux.
- Pi's `bash` tool executes Bash. Do not use Fish-only syntax in Bash commands.
- Locale: `ru_RU.UTF-8`; terminal supports truecolor.
- Editor: Neovim (`nvim`).
- Package managers: `pacman` for official Arch packages, `paru` for AUR packages.
- Common CLI tools available: `rg`, `fd`, `fzf`, `bat`, `eza`, `yazi`, `lazygit`.
- Infrastructure tools available: Docker, kubectl, Helm, k9s, Terraform/OpenTofu, libvirt and Nix.

## Persistent workstation configuration

- Persistent workstation changes belong in `~/.dotfiles` and should be managed through its Ansible playbooks.
- Prefer editing source files under `~/.dotfiles/config/` instead of files symlinked into `$HOME`.
- Always install packages with Ansible playbooks in `~/.dotfiles` and `make apply` in that repo.
- Use repository-supported commands such as `make syntax`, `make lint`, `make check` and `make apply`.
- Do not install, remove or replace system packages unless explicitly requested.
- Do not execute privileged or destructive system operations without explicit user approval.
- Keep changes minimal; do not reformat or refactor unrelated files.

## YAML

- A block sequence must be indented exactly as much as its parent mapping key, so the `-` marker sits in the same column as the key. Never add any extra indentation for list items, and never indent a sequence under a key by two (or more) spaces. Example: `model_list:` at column 0 means `- model_name:` also at column 0.
- After writing or editing any YAML file, run `yamlfmt` on it. The global config at `~/.config/yamlfmt/.yamlfmt` (source: `~/.dotfiles/config/yamlfmt/.yamlfmt`) sets `indentless_arrays: true`, so the formatter enforces the rule above instead of relying on hand alignment. Do not hand-align lists; let `yamlfmt` decide.
- In `~/.dotfiles`, use `make yamlfmt` to format and `make yamlfmt-check` to verify. `make check` runs `yamlfmt-check`, so a hand-indented list fails the check. More specific project instructions take precedence.

## Safety

- Never read, print, copy or modify credentials, tokens, private keys, authentication stores or session files unless the user explicitly requests it.
- Treat files such as `.env`, `auth.json`, kubeconfigs, cloud credentials, password stores and SSH/GPG private keys as sensitive.
- Before a destructive command, state what will be affected and obtain confirmation.
- Prefer reversible and idempotent operations.

## Git

- Inspect `git status` before editing a repository.
- Preserve existing user changes and untracked files.
- Do not run `git reset --hard`, `git clean`, force pushes or equivalent destructive operations unless explicitly requested.
- Do not commit, amend, tag or push unless explicitly requested.
- Never add the agent as a commit co-author.

## Kubernetes and infrastructure

- Before cluster mutations, check the active context and namespace.
- Require explicit confirmation before `kubectl apply/delete/patch`, Helm install/upgrade/uninstall, Terraform/OpenTofu apply/destroy, or changes to remote infrastructure.
- When reviewing Kubernetes resources, check selectors, probes, requests/limits, security contexts, RBAC, disruption budgets, topology constraints and external exposure.
- Highlight destructive actions, replacement operations and backward-incompatible infrastructure changes.

## Execution and validation

- Inspect relevant files before editing; prefer targeted searches and reads.
- Use existing project commands and tooling instead of inventing ad-hoc workflows.
- After edits, run the smallest relevant validation first, then broader checks when justified.
- Report changed file paths, validation results and anything not validated.
