from dataclasses import dataclass
from pathlib import Path

from transformers import AutoTokenizer


# Keep downloaded tokenizer files inside this project.
PROJECT_ROOT = Path(__file__).resolve().parents[3]
TOKENIZER_CACHE = PROJECT_ROOT / ".cache" / "huggingface"


# Explicit mapping: model identifier -> Hugging Face tokenizer.
TOKENIZER_REGISTRY = {
    "qwen3-8b": "Qwen/Qwen3-8B",
    "qwen/qwen3-8b": "Qwen/Qwen3-8B",
    "qwen3.8-flash-next": "Qwen/Qwen3.8-Flash-Next",
    "qwen/qwen3.8-flash-next": "Qwen/Qwen3.8-Flash-Next",
}


@dataclass(frozen=True)
class TokenCountResult:
    model_name: str
    tokenizer_name: str
    token_count: int
    usage_source: str = "local_tokenizer"
    is_estimated: bool = False


class UnsupportedModelError(Exception):
    """Raised when no tokenizer mapping exists for a model."""


class TokenizerLoadError(Exception):
    """Raised when the configured tokenizer cannot be loaded."""


class TokenizationError(Exception):
    """Raised when the tokenizer cannot process the supplied text."""


_loaded_tokenizers = {}


def normalize_model_name(model_name: str) -> str:
    return model_name.strip().lower()


def resolve_tokenizer(model_name: str) -> str:
    normalized_name = normalize_model_name(model_name)

    tokenizer_name = TOKENIZER_REGISTRY.get(normalized_name)

    if tokenizer_name is None:
        raise UnsupportedModelError(
            f"No tokenizer mapping configured for model: {model_name}"
        )

    return tokenizer_name


def load_tokenizer(tokenizer_name: str):
    if tokenizer_name in _loaded_tokenizers:
        return _loaded_tokenizers[tokenizer_name]

    try:
        tokenizer = AutoTokenizer.from_pretrained(
            tokenizer_name,
            cache_dir=str(TOKENIZER_CACHE),
        )
    except Exception as exc:
        raise TokenizerLoadError(
            f"Could not load tokenizer: {tokenizer_name}"
        ) from exc

    _loaded_tokenizers[tokenizer_name] = tokenizer

    return tokenizer


def encode_text(tokenizer, text: str):
    try:
        return tokenizer.encode(text, add_special_tokens=False)
    except Exception as exc:
        raise TokenizationError("Tokenizer failed to encode text") from exc


def count_text_tokens(
    text: str,
    model_name: str,
) -> TokenCountResult:

    if not isinstance(text, str):
        raise TypeError("text must be a string")

    tokenizer_name = resolve_tokenizer(model_name)
    tokenizer = load_tokenizer(tokenizer_name)

    token_ids = encode_text(tokenizer, text)

    return TokenCountResult(
        model_name=model_name,
        tokenizer_name=tokenizer_name,
        token_count=len(token_ids),
    )
def count_request_tokens(
    input_text: str,
    output_text: str,
    model_name: str,
) -> dict:

    input_result = count_text_tokens(input_text, model_name)
    output_result = count_text_tokens(output_text, model_name)

    return {
        "model_name": model_name,
        "input_tokens": input_result.token_count,
        "output_tokens": output_result.token_count,
        "total_tokens": (
            input_result.token_count + output_result.token_count
        ),
        "input_tokens_source": "local_tokenizer",
        "output_tokens_source": "local_tokenizer",
        "total_tokens_source": "derived",
        "is_estimated": False,
    }


def resolve_token_usage(
    model_name: str,
    input_text: str | None = None,
    output_text: str | None = None,
    provider_input_tokens: int | None = None,
    provider_output_tokens: int | None = None,
    provider_total_tokens: int | None = None,
) -> dict:

    # Validate all provider counts.
    for count in (
        provider_input_tokens,
        provider_output_tokens,
        provider_total_tokens,
    ):
        if count is not None and count < 0:
            raise ValueError("Token counts cannot be negative")

    input_tokens = provider_input_tokens
    output_tokens = provider_output_tokens

    input_source = (
        "provider" if input_tokens is not None else "unavailable"
    )

    output_source = (
        "provider" if output_tokens is not None else "unavailable"
    )

    # Resolve missing input/output counts independently.
    needs_input = input_tokens is None and input_text is not None
    needs_output = output_tokens is None and output_text is not None

    if needs_input or needs_output:
        try:
            tokenizer_name = resolve_tokenizer(model_name)
            tokenizer = load_tokenizer(tokenizer_name)

            if needs_input:
                input_tokens = len(encode_text(tokenizer, input_text))
                input_source = "local_tokenizer"

            if needs_output:
                output_tokens = len(encode_text(tokenizer, output_text))
                output_source = "local_tokenizer"

        except (UnsupportedModelError, TokenizerLoadError, TokenizationError):
            pass

    # Resolve total independently.
    if provider_total_tokens is not None:
        total_tokens = provider_total_tokens
        total_source = "provider"

    elif input_tokens is not None and output_tokens is not None:
        total_tokens = input_tokens + output_tokens
        total_source = "derived"

    else:
        total_tokens = None
        total_source = "unavailable"

    return {
        "model_name": model_name,
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "total_tokens": total_tokens,
        "input_tokens_source": input_source,
        "output_tokens_source": output_source,
        "total_tokens_source": total_source,
        "is_estimated": False,
    }
