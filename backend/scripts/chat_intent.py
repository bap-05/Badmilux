"""Train, evaluate, and try the Badmilux chat intent classifier on a CPU."""

import argparse
import csv
import json
import math
import sys
import tempfile
from collections import Counter, defaultdict
from pathlib import Path


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.services.chat_intent import DATA_DIR, MODEL_PATH, UNCERTAIN, WORD_PATTERN, features, fold, predict


def message_key(message: str) -> tuple[str, ...]:
    return tuple(WORD_PATTERN.findall(fold(message)))


def read_examples(path: Path) -> list[tuple[str, str]]:
    examples = []
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as source:
        for line, row in enumerate(csv.reader(source, delimiter="\t"), start=1):
            if not row:
                continue
            if len(row) != 2 or not row[0].strip() or not message_key(row[1]):
                raise ValueError(f"{path.name}:{line} must contain a label and a message separated by a tab")
            label, message = (cell.strip() for cell in row)
            normalized = message_key(message)
            if normalized in seen:
                raise ValueError(f"{path.name}:{line} repeats a normalized message")
            seen.add(normalized)
            examples.append((label, message))
    if not examples:
        raise ValueError(f"{path.name} is empty")
    return examples


def train(examples: list[tuple[str, str]]) -> dict:
    by_label = defaultdict(Counter)
    label_counts = Counter()
    document_counts = Counter()
    for label, message in examples:
        terms = features(message)
        by_label[label].update(terms)
        document_counts.update(terms)
        label_counts[label] += 1

    vocabulary = sorted(term for term, count in document_counts.items() if count >= 2)
    if len(label_counts) < 2 or not vocabulary or UNCERTAIN in label_counts:
        raise ValueError("Training needs at least two intent labels and shared vocabulary")

    labels = {}
    for label in sorted(by_label):
        counts = {term: by_label[label][term] for term in vocabulary if by_label[label][term]}
        labels[label] = {
            "log_prior": math.log(label_counts[label] / len(examples)),
            "log_denominator": math.log(sum(counts.values()) + len(vocabulary)),
            "counts": counts,
        }
    return {"algorithm": "multinomial_naive_bayes", "vocabulary": vocabulary, "labels": labels}


def evaluate(model: dict, training_set: Path, evaluation_set: Path) -> None:
    training_messages = {message_key(message) for _, message in read_examples(training_set)}
    examples = read_examples(evaluation_set)
    if any(message_key(message) in training_messages for _, message in examples):
        raise ValueError("Evaluation set contains messages already used in training")
    if unknown_labels := {label for label, _ in examples} - model["labels"].keys():
        raise ValueError(f"Evaluation set contains unknown labels: {', '.join(sorted(unknown_labels))}")

    totals = Counter()
    correct = Counter()
    review = 0
    for expected, message in examples:
        actual, gap = predict(model, message)
        totals[expected] += 1
        if actual == expected:
            correct[expected] += 1
        else:
            print(f"{expected} -> {actual} (gap {gap:.3f}): {message}")
        if actual == UNCERTAIN:
            review += 1

    for label in sorted(totals):
        print(f"{label}: {correct[label]}/{totals[label]}")
    count = correct.total()
    print(f"Accuracy: {count}/{len(examples)} ({count / len(examples):.1%})")
    print(f"Needs review: {review}/{len(examples)}")


def save_model(path: Path, model: dict) -> None:
    output = tempfile.NamedTemporaryFile(dir=path.parent, mode="w", encoding="utf-8", delete=False)
    temporary = Path(output.name)
    try:
        with output:
            json.dump(model, output, separators=(",", ":"))
            output.write("\n")
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, default=MODEL_PATH)
    commands = parser.add_subparsers(dest="command", required=True)
    train_command = commands.add_parser("train")
    train_command.add_argument("--train-set", type=Path, default=DATA_DIR / "train.tsv")
    evaluation = commands.add_parser("evaluate")
    evaluation.add_argument("--train-set", type=Path, default=DATA_DIR / "train.tsv")
    evaluation.add_argument("--eval-set", type=Path, default=DATA_DIR / "holdout.tsv")
    prediction = commands.add_parser("predict")
    prediction.add_argument("message", nargs="+")

    args = parser.parse_args()
    try:
        if args.command == "train":
            examples = read_examples(args.train_set)
            model = train(examples)
            save_model(args.model, model)
            print(f"Trained on {len(examples)} messages across {len(model['labels'])} intents")
            print(args.model)
        else:
            model = json.loads(args.model.read_text(encoding="utf-8"))
            if args.command == "evaluate":
                evaluate(model, args.train_set, args.eval_set)
            else:
                label, gap = predict(model, " ".join(args.message))
                print(f"{label} (gap {gap:.3f})")
    except (OSError, ValueError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    main()
