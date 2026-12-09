"""Rewrite the reasoning effort per deployment.

Pi sends one effort level for a whole model group, but LiteLLM may route that
group to providers that accept different sets. Refuseless only understands
off, low, high and max, while OpenCode Go and Surplus accept every level.
This hook runs after a deployment is chosen and before the request leaves the
proxy, so it can translate the client value for the deployment that will
actually serve it.
"""

from typing import Any, Optional

from litellm.integrations.custom_logger import CustomLogger

# Deployment api_base fragment -> the efforts that deployment accepts.
SUPPORTED: dict[str, frozenset[str]] = {
    "refuseless.com": frozenset({"off", "low", "high", "max"}),
}

# Client level -> closest level the deployment accepts.
FALLBACK: dict[str, str] = {
    "minimal": "low",
    "medium": "high",
    "xhigh": "max",
}


class EffortMap(CustomLogger):
    async def async_pre_call_deployment_hook(
        self, kwargs: dict[str, Any], call_type: Optional[Any] = None
    ) -> Optional[dict[str, Any]]:
        api_base = str(kwargs.get("api_base") or "")
        effort = kwargs.get("reasoning_effort")
        if not isinstance(effort, str):
            return kwargs
        for fragment, allowed in SUPPORTED.items():
            if fragment in api_base and effort not in allowed:
                kwargs["reasoning_effort"] = FALLBACK.get(effort, "high")
        return kwargs


proxy_handler_instance = EffortMap()
