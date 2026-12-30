from pathlib import Path
import json
import re

ROOT = Path(__file__).resolve().parents[1]
lines = (ROOT / "_extract.txt").read_text(encoding="utf-8").splitlines()

unit_heads = []
for i, line in enumerate(lines):
    m = re.match(r"^Unit (\d+):\s+(.+)$", line)
    if m:
        rest = m.group(2).strip()
        code_m = re.search(r"\(([A-Z0-9]+)(\*)?\)$", rest)
        code = code_m.group(1) if code_m else None
        title = re.sub(r"\s*\([A-Z0-9]+\*?\)$", "", rest).strip()
        unit_heads.append(
            {"index": i, "number": int(m.group(1)), "title": title, "code": code}
        )

quiz_starts = [
    i for i, line in enumerate(lines) if "10-Question Practice Quiz" in line
]

modules = []
for qi, start in enumerate(quiz_starts):
    end = quiz_starts[qi + 1] if qi + 1 < len(quiz_starts) else len(lines)
    block = lines[start:end]
    head = next((u for u in unit_heads if u["index"] < start), None)
    # nearest preceding unit heading
    preceding = [u for u in unit_heads if u["index"] < start]
    head = preceding[-1] if preceding else None

    questions = []
    q = None
    for line in block:
        qm = re.match(r"^Q(\d+)\.\s*(.+)$", line)
        if qm:
            if q:
                questions.append(q)
            q = {
                "id": int(qm.group(1)),
                "prompt": qm.group(2).strip(),
                "choices": {},
            }
            continue
        om = re.match(r"^([A-D])\)\s*(.+)$", line)
        if om and q is not None:
            q["choices"][om.group(1)] = om.group(2).strip()
            continue
        if line.startswith("Answer Key"):
            if q:
                questions.append(q)
                q = None
            break

    # Answer key: after header rows Q# / Answer / Why It Matters
    answers = {}
    in_key = False
    pending_q = None
    pending_letter = None
    for line in block:
        if line.startswith("Answer Key"):
            in_key = True
            continue
        if not in_key:
            continue
        if line in {"Q#", "Answer", "Why It Matters"}:
            continue
        if re.match(r"^Q\d+$", line):
            pending_q = int(line[1:])
            pending_letter = None
            continue
        if pending_q is not None and pending_letter is None and re.match(r"^[A-D]$", line):
            pending_letter = line
            continue
        if pending_q is not None and pending_letter is not None:
            answers[pending_q] = {"correct": pending_letter, "why": line}
            pending_q = None
            pending_letter = None

    for question in questions:
        key = answers.get(question["id"])
        if not key:
            raise SystemExit(f"Missing answer for unit {head} Q{question['id']}")
        question["correct"] = key["correct"]
        question["why"] = key["why"]
        if set(question["choices"]) != {"A", "B", "C", "D"}:
            raise SystemExit(
                f"Bad choices unit {head['number']} Q{question['id']}: {question['choices'].keys()}"
            )

    if len(questions) != 10:
        raise SystemExit(
            f"Expected 10 questions for unit {head['number'] if head else '?'}, got {len(questions)}"
        )

    slug = f"u{head['number']:02d}"
    modules.append(
        {
            "id": slug,
            "number": head["number"],
            "code": head["code"],
            "title": head["title"],
            "shortCode": f"M{head['number']:02d}",
            "questions": questions,
        }
    )

out_dir = ROOT / "public" / "data"
out_dir.mkdir(parents=True, exist_ok=True)
payload = {
    "book": "VETASSESS Fitter (General) — ANZSCO 323211",
    "subtitle": "Workshop-floor field guide practice quizzes",
    "modules": modules,
}
(out_dir / "modules.json").write_text(
    json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
)
print(f"Wrote {len(modules)} modules, {sum(len(m['questions']) for m in modules)} questions")
for m in modules:
    print(f"{m['id']} {m['code']} {m['title']}")
