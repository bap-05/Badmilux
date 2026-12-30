"""Load the trained CPU classifier used as a hint by catalog advice."""

import json
import logging
import math
import re
import unicodedata
from functools import cache
from pathlib import Path


DATA_DIR = Path(__file__).resolve().parents[2] / "chat_intent"
MODEL_PATH = DATA_DIR / "model.json"
UNCERTAIN = "needs_review"
MIN_SCORE_GAP = 0.12
WORD_PATTERN = re.compile(r"[^\W_]+")
MONEY_PATTERN = re.compile(r"\b\d+(?:[.,]\d+)?\s*(?:tr(?:ieu)?\d*|k|nghin|ngan|dong)\b")
logger = logging.getLogger(__name__)


def fold(message: str) -> str:
    folded = unicodedata.normalize("NFD", message.casefold().replace("đ", "d"))
    return "".join(char for char in folded if not unicodedata.combining(char))


def features(message: str) -> set[str]:
    words = WORD_PATTERN.findall(MONEY_PATTERN.sub(" giatien ", fold(message)))
    result = {f"word:{word}" for word in words}
    result.update(f"pair:{left} {right}" for left, right in zip(words, words[1:]))
    for word in words:
        padded = f"^{word}$"
        result.update(f"char:{padded[index:index + 3]}" for index in range(len(padded) - 2))
    return result


def predict(model: dict, message: str) -> tuple[str, float]:
    known = sorted(features(message).intersection(model["vocabulary"]))
    if len(known) < 2:
        return UNCERTAIN, 0.0

    scores = []
    for label, parameters in model["labels"].items():
        # Laplace smoothing gives features unseen in this label a finite score.
        score = parameters["log_prior"] + sum(
            math.log1p(parameters["counts"].get(term, 0)) - parameters["log_denominator"]
            for term in known
        )
        scores.append((score, label))

    scores.sort(reverse=True)
    best_score, best_label = scores[0]
    gap = (best_score - scores[1][0]) / len(known)
    return (best_label if gap >= MIN_SCORE_GAP else UNCERTAIN), gap


@cache
def load_model() -> dict | None:
    try:
        model = json.loads(MODEL_PATH.read_text(encoding="utf-8"))
        if model["algorithm"] != "multinomial_naive_bayes" or len(model["labels"]) < 2:
            raise ValueError("Unsupported intent model")
        model["vocabulary"] = frozenset(model["vocabulary"])
        return model
    except (OSError, ValueError, TypeError, KeyError) as error:
        logger.warning("Chat intent model unavailable: %s", error)
        return None


def classify(message: str) -> str:
    model = load_model()
    if model is None:
        return UNCERTAIN
    try:
        return predict(model, message)[0]
    except (ValueError, TypeError, KeyError, AttributeError):
        logger.warning("Chat intent model contains invalid data")
        return UNCERTAIN
