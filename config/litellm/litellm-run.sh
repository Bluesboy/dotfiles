#!/bin/sh
# LiteLLM launcher: opencode-console owns the OAuth token and refreshes it on
# demand, so the gateway reads a fresh one every time the service starts.
set -eu

OC="${HOME}/.local/share/opencode-console/cli/opencode-console"

if [ -x "$OC" ]; then
	OPENCODE_TOKEN="$("$OC" token)"
	export OPENCODE_TOKEN
fi

exec "${HOME}/.local/bin/litellm" \
	--config "${HOME}/.config/litellm/config.yaml" \
	--host 127.0.0.1 \
	--port 4000
