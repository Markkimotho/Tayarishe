"""Planning figures for specific Ollama tags, independent of the inference defaults."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Profile:
    parameters: str
    download_gb: float
    memory_gb: int
    use: str

    def requirements(self, tag: str) -> dict:
        return dict(tag=tag, parameters=self.parameters, download_gb=self.download_gb, memory_gb=self.memory_gb)


# Approximate default downloads from https://ollama.com/library/<family>.
# Memory is a planning target for one short session including host overhead, not a minimum.
PROFILES = {
    'qwen2.5:0.5b': Profile('0.5B', 0.4, 4, 'Quick drafts on limited hardware. Check detailed answers carefully.'),
    'llama3.2:1b': Profile('1B', 1.3, 6, 'Short definitions and quick recall on modest hardware.'),
    'llama3.2:3b': Profile('3B', 2, 8, 'Flashcards, summaries and short practice rounds.'),
    'qwen2.5:7b': Profile('7B', 4.7, 12, 'Quizzes and structured answers'),
    'llama3.1:8b': Profile('8B', 4.9, 12, 'Conversational study and follow-up questions.'),
    'mistral': Profile('7B', 4.4, 12, 'Short explanations and rewriting notes.'),
    'gemma2:9b': Profile('9B', 5.4, 16, 'Summarising notes and explaining concepts in plain language.'),
    'glm4:9b': Profile('9B', 5.5, 16, 'Multilingual study and recap.'),
    'deepseek-r1:7b': Profile('7B', 4.7, 12, 'Working through maths and technical practice step by step.'),
}

# Opt-in only. Adding a large download here must never expand automatic multi-model analysis.
ADVANCED = {
    'qwen3:14b': Profile('14B', 9.3, 16, 'Follow-up questions that connect several concepts.'),
    'deepseek-r1:14b': Profile('14B', 9, 16, 'Checking intermediate steps in maths and algorithms.'),
    'gpt-oss:20b': Profile('20B', 14, 24, 'Reasoning through constraints and planning a solution.'),
    'gemma2:27b': Profile('27B', 16, 24, 'Comparing sources and drafting a detailed explanation.'),
    'qwen3:32b': Profile('32B', 20, 32, 'Multi-part questions and technical interview follow-ups.'),
    'qwen2.5-coder:32b': Profile('32B', 20, 32, 'Code review, debugging and finding missing test cases.'),
    'deepseek-r1:32b': Profile('32B', 20, 32, 'Algorithm proofs, complexity analysis and edge cases.'),
    'deepseek-r1:70b': Profile('70B', 43, 64, 'Difficult derivations and alternative solution strategies.'),
    'llama3.3:70b': Profile('70B', 43, 64, 'System design interviews and detailed critiques of trade-offs.'),
    'qwen2.5:72b': Profile('72B', 47, 64, 'Synthesising evidence across several topics or languages.'),
    'gpt-oss:120b': Profile('120B', 65, 96, 'Complex technical scenarios with competing constraints.'),
    'qwen3:235b': Profile('235B', 142, 192, 'Extended reasoning and design reviews on high-memory servers.'),
}


def profile_for(tag: str) -> Profile | None:
    name = tag.removesuffix(':latest')
    return PROFILES.get(name) or ADVANCED.get(name)


def reasoning_mode(tag: str, *, checking: bool = False) -> bool | str | None:
    """Keep the reasoning field separate on known tags. GPT-OSS uses named levels."""
    if not profile_for(tag):
        return None
    family = tag.partition(':')[0]
    if family == 'gpt-oss':
        return 'low' if checking else 'medium'
    if family == 'qwen3':
        return not checking
    if family == 'deepseek-r1':
        return True
    return None
