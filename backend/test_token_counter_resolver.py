import unittest
from unittest.mock import patch

from app.services import token_counter


class FakeTokenizer:
    def encode(self, text, add_special_tokens=False):
        token_counts = {
            "input example": 3,
            "output example": 4,
        }
        return list(range(token_counts[text]))


class TestResolveTokenUsage(unittest.TestCase):

    def test_both_counts_from_provider(self):
        result = token_counter.resolve_token_usage(
            model_name="qwen3-8b",
            provider_input_tokens=100,
            provider_output_tokens=50,
        )

        self.assertEqual(result["input_tokens"], 100)
        self.assertEqual(result["output_tokens"], 50)
        self.assertEqual(result["total_tokens"], 150)
        self.assertEqual(result["input_tokens_source"], "provider")
        self.assertEqual(result["output_tokens_source"], "provider")
        self.assertEqual(result["total_tokens_source"], "derived")

    def test_missing_output_count_uses_local_tokenizer(self):
        with patch.object(
            token_counter, "load_tokenizer", return_value=FakeTokenizer()
        ):
            result = token_counter.resolve_token_usage(
                model_name="qwen3-8b",
                input_text="input example",
                output_text="output example",
                provider_input_tokens=100,
            )

        self.assertEqual(result["input_tokens"], 100)
        self.assertEqual(result["output_tokens"], 4)
        self.assertEqual(result["total_tokens"], 104)
        self.assertEqual(result["input_tokens_source"], "provider")
        self.assertEqual(result["output_tokens_source"], "local_tokenizer")
        self.assertEqual(result["total_tokens_source"], "derived")

    def test_provider_total_only(self):
        result = token_counter.resolve_token_usage(
            model_name="qwen3-8b",
            provider_total_tokens=200,
        )

        self.assertIsNone(result["input_tokens"])
        self.assertIsNone(result["output_tokens"])
        self.assertEqual(result["total_tokens"], 200)
        self.assertEqual(result["total_tokens_source"], "provider")

    def test_unknown_model_returns_unavailable_counts(self):
        result = token_counter.resolve_token_usage(
            model_name="unknown-model",
            input_text="input example",
            output_text="output example",
        )

        self.assertIsNone(result["input_tokens"])
        self.assertIsNone(result["output_tokens"])
        self.assertIsNone(result["total_tokens"])
        self.assertEqual(result["input_tokens_source"], "unavailable")
        self.assertEqual(result["output_tokens_source"], "unavailable")
        self.assertEqual(result["total_tokens_source"], "unavailable")

    def test_missing_usage_and_text_returns_unavailable(self):
        result = token_counter.resolve_token_usage(
            model_name="qwen3-8b",
        )

        self.assertIsNone(result["input_tokens"])
        self.assertIsNone(result["output_tokens"])
        self.assertIsNone(result["total_tokens"])
        self.assertEqual(result["input_tokens_source"], "unavailable")
        self.assertEqual(result["output_tokens_source"], "unavailable")
        self.assertEqual(result["total_tokens_source"], "unavailable")


    def test_tokenizer_load_failure_returns_unavailable(self):
        with patch.object(
            token_counter,
            "load_tokenizer",
            side_effect=token_counter.TokenizerLoadError("Simulated failure"),
        ):
            result = token_counter.resolve_token_usage(
                model_name="qwen3-8b",
                input_text="input example",
                output_text="output example",
                provider_input_tokens=100,
            )

        self.assertEqual(result["input_tokens"], 100)
        self.assertIsNone(result["output_tokens"])
        self.assertEqual(result["total_tokens_source"], "unavailable")
        self.assertEqual(result["input_tokens_source"], "provider")
        self.assertEqual(result["output_tokens_source"], "unavailable")


    def test_encoding_failure_preserves_successful_counts(self):
        class PartiallyFailingTokenizer:
            def encode(self, text, add_special_tokens=False):
                if text == "output example":
                    raise RuntimeError("Simulated encoding failure")
                return [1, 2, 3]

        with patch.object(
            token_counter,
            "load_tokenizer",
            return_value=PartiallyFailingTokenizer(),
        ):
            result = token_counter.resolve_token_usage(
                model_name="qwen3-8b",
                input_text="input example",
                output_text="output example",
            )

        self.assertEqual(result["input_tokens"], 3)
        self.assertIsNone(result["output_tokens"])
        self.assertIsNone(result["total_tokens"])
        self.assertEqual(result["input_tokens_source"], "local_tokenizer")
        self.assertEqual(result["output_tokens_source"], "unavailable")
        self.assertEqual(result["total_tokens_source"], "unavailable")

    def test_negative_provider_count_raises_error(self):
        with self.assertRaises(ValueError):
            token_counter.resolve_token_usage(
                model_name="qwen3-8b",
                provider_input_tokens=-1,
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
