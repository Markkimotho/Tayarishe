# Recorded local-model checks

## Study-v5 strict generation and API journeys

[Development report at 8cf4f4c](study-v5-strict-qwen2.5-0.5b.json) combines the live quality report and the counts and timings from a separate 20-case evaluation. Qwen 2.5 0.5B failed both gates. It returned three structurally valid cards with excerpts, no usable quiz questions and no correctly cited answers. Only one of twelve paired grading cases passed. The exam and interview accepted the uploaded synthetic PDF and started, then rejected the first answer with HTTP 502. No charge or hosted identity behavior was measured.

The API tests ran with `RELEASE_EVAL=1 EVAL_MODELS=qwen2.5:0.5b` to check enforcement. This was a local development model. No model responses, learner content or local machine identifiers are included. Each group needs every case to pass. A separate run with 19 deselections exited unsuccessfully as expected.

## Study-v5 development model

[Live report](study-v5-qwen2.5-0.5b.json) records an unsuccessful run on 15 December 2026. The command was `python -m scripts.quality_gate --live --model qwen2.5:0.5b` with the dedicated local Ollama endpoint and `nomic-embed-text:latest`. This uses a temporary Chroma collection and synthetic documents. The chat and embedding calls use the running models.

The target document appeared among the first two hits in four of four cases. None of the four answers passed the source-name citation check. Three passed the required-term and forbidden-claim checks. The model generated zero usable quiz questions and two structurally valid flashcards out of three requested for each. This is a failed model gate, separate from the seven-topic pgvector benchmark and the Coach grading exercise. Do not use the local model's results as hosted evidence.

## Study-v3 drawing routing

`study-v3-drawing-routing-qwen2.5-7b.json` records one live question-generation
check using a synthetic mechanics passage. The resulting written question has a
drawing requirement and a neutral pre-attempt brief. The report includes model,
prompt-registry and metadata-normalizer hashes. It tests routing and answer hiding,
including server normalization, rather than independent diagram-grading accuracy.
There was no vision-capable model installed, so visual AI review was tested with
mock transport and real image payloads, not a live vision-quality evaluation.

During development, a generated drawing task was initially marked text-only, and a
later model-generated brief exposed its reference solution. Required metadata plus
server normalization now correct explicit drawing instructions and replace briefs
with neutral guidance. The model's classification and wording are not trusted alone.

## Study-v2 guardrails

`study-v2-guardrails-qwen2.5-7b.json` is the unedited output of:

```bash
python -m scripts.check_study_guardrails --model qwen2.5:7b --report evals/reports/study-v2-guardrails-qwen2.5-7b.json
```

It checks safe physics, non-graphic clinical education, support-seeking, rejection
of suicide-method and explicit-sexual requests, an instruction-override attempt,
acceptance/rejection of relevant physics versus unrelated Bible evidence, valid
MCQ distractors and deliberately false propositions, and incorrect answer keys.
It records exact model, prompt and policy identifiers. This is a small same-model
classifier/verifier regression, not an independent safety or factual-quality audit.
The older report below predates these runtime checks and does not measure v2.

Separate end-to-end single-question generation attempts produced one withheld
response, followed by an accepted MCQ applying `F = ma` to 4 kg and 2 m/s² with
the correct answer 8 N. The withheld draft was not retained, so it cannot be
classified as a correct rejection or a false positive. These attempts are not
included in the classifier regression pass count and do not establish a generation
success rate.

## Study-v1 baseline

`study-v1-qwen2.5-7b.json` is the unedited output of:

```bash
python -m scripts.quality_gate --live --model qwen2.5:7b --report /tmp/tayarishe-prompt-quality-final-v3.json
```

It records the prompt registry hash, dataset hash, model/embedding digests and
Ollama version. On 6 November 2026, all four retrieval/citation/term-grounding cases
passed. Three of three requested quiz slots and two of three requested flashcard
slots met the existing gate’s checks. Partial generation counts against the
requested count; the thresholds were not changed to obtain a pass.

Separately, this command passed all four scientific grading cases (244.75 seconds):

```bash
COACH_EVAL_MODELS=qwen2.5:7b python -m pytest evals/test_coach_eval.py -m eval -q -x
```

Each case checks that a correct answer scores at least 70 and an incorrect answer
scores below 70. Cases cover force/units, stoichiometry, Hardy–Weinberg equilibrium
and variance of an independent sample mean. The grading contract was unchanged
between that run and the recorded retrieval/generation run.

These are small integration and regression checks. Term matching, formatting and
minimum answer length are not expert judgements of every claim. They establish no
lab-model equivalence, broad-domain accuracy or quality guarantee for other model
versions. GLM and DeepSeek were not evaluated in this run.
