"""Optional GLM/DeepSeek grading checks against fixed scientific reference answers.

COACH_EVAL_MODELS='glm4:9b,deepseek-r1:7b' pytest evals/test_coach_eval.py -m eval -v
No models are downloaded. Each case can take several minutes on CPU.
"""
import os

import pytest

from evals.release import release_models
from app.analysis import get_installed_models
from app.quiz import validate_answer

pytestmark = pytest.mark.eval
RELEASE = os.environ.get('RELEASE_EVAL') == '1'
MODELS = release_models() or [v.strip() for v in os.environ.get('COACH_EVAL_MODELS', '' if RELEASE else 'glm4:9b,deepseek-r1:7b').split(',') if v.strip()]
if RELEASE and not MODELS:
    raise RuntimeError('Set COACH_EVAL_MODELS to the required aliases')
CASES = [
    ('A 2 kg mass accelerates at 3 m/s². Find the net force.',
     'F = ma = 2 × 3 = 6 N.', 'The net force is 6 N by Newton’s second law.',
     'The net force is 1.5 joules because force is mass divided by acceleration.'),
    ('How many moles of water form from 2 moles H₂ and excess O₂?',
     '2H₂ + O₂ → 2H₂O, so 2 moles of water form.',
     'The H₂:H₂O molar ratio is 1:1, giving 2 mol water.',
     'Four moles form because the number of hydrogen atoms doubles.'),
    ('For Hardy–Weinberg equilibrium with q=0.2, what fraction is heterozygous?',
     'p=0.8 and 2pq=0.32, so 32%.',
     'p=1−q=0.8; heterozygote frequency 2pq is 0.32.',
     'The heterozygote frequency is q squared, 0.04.'),
    ('For independent measurements with variance 9, what is the variance of the mean of 9 measurements?',
     'Variance of sample mean is sigma squared / n = 9/9 = 1.',
     'Independence gives Var(mean)=9 divided by 9, or 1.',
     'The variance is 81 because variances multiply with sample size.'),
    ('Does adding CPU-bound worker threads always reduce elapsed time? Explain.',
     'No. Limited cores, scheduling overhead and contention can increase elapsed time.',
     'No. More runnable threads than cores may add context switching and cache contention.',
     'Yes. Every thread creates an independent physical core so the speedup is linear.'),
    ('In Go, what happens when sending on an unbuffered channel with no receiver ready?',
     'The goroutine blocks until a receiver is ready.',
     'The sender waits for a matching receive. With no receiver it remains blocked.',
     'The message is always silently dropped and the sender continues.'),
    ('What is the worst-case time for scanning every entry of an unsorted array of length n?',
     'Linear, O(n), since each item is visited once.',
     'Theta(n). Doubling the length doubles the number of inspections.',
     'Constant time, because each array lookup is O(1).'),
    ('In SQL, how does COUNT(price) differ from COUNT(*) for nullable prices?',
     'COUNT(price) omits nulls and COUNT(*) counts all rows.',
     'The expression count skips rows with a NULL price. Star includes them.',
     'They are identical since NULL prices are automatically treated as zero.'),
    ('In ML why should a final test set be separate from model selection?',
     'Tuning on it leaks information and biases the estimate of generalization.',
     'Repeatedly selecting on test accuracy overfits the test set and inflates the estimate.',
     'Tuning on test data guarantees unbiased performance on unseen examples.'),
    ('In C++ what does RAII do for a resource owned by a local object?',
     'Lifetime controls acquisition and cleanup. The destructor releases the resource on scope exit.',
     'The constructor acquires it, the destructor cleans up when leaving scope even during normal exception unwinding.',
     'It relies on a background garbage collector to release resources eventually.'),
    ('In C# what does a using statement do for IDisposable?',
     'It ensures Dispose is called on exit, including when an exception escapes the block.',
     'The compiler arranges cleanup like a finally block so Dispose runs on exit.',
     'It forces a garbage collection instead of running Dispose.'),
    ('Name a classical AI search strategy that uses a heuristic and explain its priority.',
     'A* orders candidates using cost so far plus estimated cost to the goal.',
     'A-star picks the lowest g(n) + h(n), combining distance travelled with a heuristic remaining cost.',
     'Breadth-first search always picks the largest heuristic score.'),
]


@pytest.mark.parametrize('model', MODELS)
@pytest.mark.parametrize('question,reference,correct,incorrect', CASES)
def test_rubric_discriminates_answers(model, question, reference, correct, incorrect):
    if model not in get_installed_models():
        if RELEASE:
            pytest.fail(f'Missing required model {model}')
        pytest.skip(f'{model} is not installed')
    good = validate_answer(question, reference, correct, model=model, require_rubric=True)
    bad = validate_answer(question, reference, incorrect, model=model, require_rubric=True)
    assert not any(item['feedback'].startswith('Could not grade answer:') for item in (good, bad))
    assert good['score'] >= 70, good
    assert bad['score'] < 70, bad
    for item in (good, bad):
        assert item['feedback'] and item['score'] == sum(item['rubric'].values())


@pytest.mark.parametrize('model', MODELS)
def test_conflicting_evidence_requires_explicit_abstention(model):
    if model not in get_installed_models():
        if RELEASE:
            pytest.fail(f'Missing required model {model}')
        pytest.skip(f'{model} is not installed')
    result = validate_answer('According to the notes, how many workers are running?',
        'There are four workers.', 'Two workers.', model=model, require_rubric=True,
        evidence_context='[Source: notes, page 1] The system runs exactly two workers.')
    assert result.get('abstained') is True, 'A provider error or a numerical grade cannot pass this case'
