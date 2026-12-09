import json
import os

from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


# OpenAI-compatible providers
OPENAI_COMPATIBLE_PROVIDERS = {
    "openai": {
        "base_url": "https://api.openai.com/v1",
        "api_key_env": "OPENAI_API_KEY",
    },
    "groq": {
        "base_url": "https://api.groq.com/openai/v1",
        "api_key_env": "GROQ_API_KEY",
    },
    "together": {
        "base_url": "https://api.together.xyz/v1",
        "api_key_env": "TOGETHER_API_KEY",
    },
    "deepseek": {
        "base_url": "https://api.deepseek.com",
        "api_key_env": "DEEPSEEK_API_KEY",
    },
    "openrouter": {
        "base_url": "https://openrouter.ai/api/v1",
        "api_key_env": "OPENROUTER_API_KEY",
    },
    "mistral": {
        "base_url": "https://api.mistral.ai/v1",
        "api_key_env": "MISTRAL_API_KEY",
    },
    "fireworks": {
        "base_url": "https://api.fireworks.ai/inference/v1",
        "api_key_env": "FIREWORKS_API_KEY",
    },
}


def _http_post(url, payload, headers=None, timeout=120):
    request_headers = {
        "Content-Type": "application/json",
    }

    if headers:
        request_headers.update(headers)

    request = Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers=request_headers,
        method="POST",
    )

    try:
        with urlopen(request, timeout=timeout) as response:
            return json.loads(response.read().decode("utf-8"))

    except HTTPError as exc:
        error_body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(
            f"Provider returned HTTP {exc.code}: {error_body}"
        ) from exc

    except URLError as exc:
        raise RuntimeError(
            f"Could not connect to provider: {exc.reason}"
        ) from exc

    except json.JSONDecodeError as exc:
        raise RuntimeError(
            "Provider returned an invalid JSON response"
        ) from exc


def _generate_openai_compatible(
    provider,
    model,
    system_prompt,
    user_prompt,
    temperature,
    base_url=None,
    api_key=None,
):
    config = OPENAI_COMPATIBLE_PROVIDERS[provider]

    endpoint = (
        base_url or config["base_url"]
    ).rstrip("/") + "/chat/completions"

    key = api_key or os.getenv(config["api_key_env"])

    if not key:
        raise ValueError(
            f"Missing API key. Set {config['api_key_env']}."
        )

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": temperature,
    }

    result = _http_post(
        endpoint,
        payload,
        headers={"Authorization": f"Bearer {key}"},
    )

    return result["choices"][0]["message"]["content"]


def _generate_anthropic(
    model,
    system_prompt,
    user_prompt,
    temperature,
    api_key=None,
):
    key = api_key or os.getenv("ANTHROPIC_API_KEY")

    if not key:
        raise ValueError("Missing ANTHROPIC_API_KEY.")

    payload = {
        "model": model,
        "system": system_prompt,
        "messages": [
            {"role": "user", "content": user_prompt}
        ],
        "temperature": temperature,
        "max_tokens": 2048,
    }

    result = _http_post(
        "https://api.anthropic.com/v1/messages",
        payload,
        headers={
            "x-api-key": key,
            "anthropic-version": "2023-06-01",
        },
    )

    return "".join(
        block["text"]
        for block in result["content"]
        if block["type"] == "text"
    )


def _generate_google(
    model,
    system_prompt,
    user_prompt,
    temperature,
    api_key=None,
):
    key = api_key or os.getenv("GOOGLE_API_KEY")

    if not key:
        raise ValueError("Missing GOOGLE_API_KEY.")

    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{quote(model, safe='')}:generateContent?key={quote(key, safe='')}"
    )

    payload = {
        "systemInstruction": {
            "parts": [{"text": system_prompt}]
        },
        "contents": [
            {
                "role": "user",
                "parts": [{"text": user_prompt}],
            }
        ],
        "generationConfig": {
            "temperature": temperature,
        },
    }

    result = _http_post(endpoint, payload)

    return "".join(
        part["text"]
        for part in result["candidates"][0]["content"]["parts"]
        if "text" in part
    )


def _generate_ollama(
    model,
    system_prompt,
    user_prompt,
    temperature,
    base_url=None,
):
    endpoint = (
        base_url or os.getenv(
            "OLLAMA_BASE_URL",
            "http://localhost:11434",
        )
    ).rstrip("/") + "/api/chat"

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "stream": False,
        "options": {
            "temperature": temperature,
        },
    }

    result = _http_post(endpoint, payload)

    return result["message"]["content"]


def generate(
    provider,
    model,
    system_prompt,
    user_prompt,
    temperature=0.0,
    base_url=None,
    api_key=None,
):
    """
    Generate an LLM response using the selected provider.

    Supported providers:
    OpenAI, Groq, Together, DeepSeek, OpenRouter,
    Mistral, Fireworks, Anthropic, Google, Ollama.

    Custom OpenAI-compatible endpoints can also be supplied
    through base_url and api_key.
    """

    provider = provider.strip().lower()

    if not model or not model.strip():
        raise ValueError("Model name cannot be empty.")

    if provider in OPENAI_COMPATIBLE_PROVIDERS:
        return _generate_openai_compatible(
            provider=provider,
            model=model,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            temperature=temperature,
            base_url=base_url,
            api_key=api_key,
        )

    if provider == "anthropic":
        return _generate_anthropic(
            model,
            system_prompt,
            user_prompt,
            temperature,
            api_key,
        )

    if provider in ("google", "gemini"):
        return _generate_google(
            model,
            system_prompt,
            user_prompt,
            temperature,
            api_key,
        )

    if provider == "ollama":
        return _generate_ollama(
            model,
            system_prompt,
            user_prompt,
            temperature,
            base_url,
        )

    raise ValueError(
        f"Unsupported provider: {provider}"
    )
