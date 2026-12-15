---
description: Compare hosted credit prices, local model downloads and memory needs before choosing a model for study or interviews.
---
# Choose a model

Open **Model info** before starting a paid activity or downloading a model.
On the web, preview another model in the comparison menu. Only **Select model**
changes your choice. Each study section remembers its selection.

On the mobile app, open **Model info** in Account or a study screen. Expand a
model to see its details and choose an available model. Your choice applies
across study messages, new quizzes, decks and new Coach sessions until you
change it, sign out or restart the app. Use **Use server default** to reset it.
An existing Coach session keeps the model it started with, including for grading.

## What does a hosted model cost?

Compare the **credits per example call** for the same workload across models.
The example uses 2,500 input tokens and 600 output tokens without caching.
Tokens are pieces of text. Your question, instructions and retrieved notes can
all count as input. A longer answer uses more output tokens.

- Check the input, cached input and output rates per 1,000 tokens.
- A complete activity can include multiple calls, follow-up questions and
  checks. The example covers one model call. The temporary credit hold can be higher.
- Open models can use starter credits. Premium requires purchased credits.
  See **Account** for pack prices. Divide the pack price by its credit count,
  then multiply by the example credits to estimate the cash cost at that pack rate.
- If the price is unavailable, reopen **Model info** before spending credits.

Hosted models work from a phone or browser. Tayarishe manages the servers and
updates. You need an internet connection and requests are processed remotely.
The gateway can change the model behind a route. A self-hosted alternative
illustrates hardware for a similar task and can give different results.

## Choose a local model for the task

For short drills, start with an installed model. For a complex question, compare
the reasoning, examples and edge cases on the same prompt. Larger models can take
longer and still make mistakes. **B** means billion parameters.

| Task | Ollama tag | Approximate download | RAM planning target |
| --- | --- | ---: | ---: |
| Interview follow-ups | [qwen3:14b](https://ollama.com/library/qwen3) | 9.3 GB | 16 GB |
| Code review and debugging | [qwen2.5-coder:32b](https://ollama.com/library/qwen2.5-coder) | 20 GB | 32 GB |
| Algorithm proofs | [deepseek-r1:70b](https://ollama.com/library/deepseek-r1) | 43 GB | 64 GB |
| System design trade-offs | [llama3.3:70b](https://ollama.com/library/llama3.3) | 43 GB | 64 GB |
| Complex scenarios | [gpt-oss:120b](https://ollama.com/library/gpt-oss) | 65 GB | 96 GB |
| Extended design reviews | [qwen3:235b](https://ollama.com/library/qwen3) | 142 GB | 192 GB |

Install Ollama on the computer or server running inference. The figures above
describe that host. Reserve extra disk space for updates. RAM targets are
planning estimates for one short session. Weight format, concurrent users and
[context length](https://docs.ollama.com/context-length) affect memory use.
A GPU with enough memory can accelerate responses. Check CPU and GPU use with
`ollama ps` while testing your actual workload.

Local inference costs zero Tayarishe credits. You pay for hardware, storage and
electricity, or for a rented server. For example, a 250 W computer running for
four hours uses 1 kWh. Apply your electricity rate to that usage.

## Understand the status

| Status | What to do |
| --- | --- |
| **Installed** | Select it and start a session |
| **Downloadable** | Choose Pull, if your role permits downloading models |
| **Unknown** | Ask the administrator to confirm the model tag and availability |
| **Unavailable: Ollama offline** | Restore the installation’s model connection before retrying |

On a personal installation, select an uninstalled model and choose **Pull**.
Where the model service supplies byte counts, download progress shows a percentage.
Wait for the ready message before beginning a session. A download can fail because
of a wrong tag, connectivity, available disk space, or server permissions.

In a shared workspace, model downloads require an administrator. The web app
asks you to confirm downloads with a known size of 9 GB or more. The mobile app
can inspect uninstalled models and select them once the server has them.

## GLM and DeepSeek

The default catalogue includes **GLM (`glm4:9b`)** and **DeepSeek (`deepseek-r1:7b`)**
alongside the existing model choices. Your administrator may configure different
tags, and other installed models can also appear.

Use the capability notes rather than the family name to decide whether a model
is suitable for Study Agent’s tools. A model can handle a written answer while
still struggling with agent actions or structured quiz output.

!!! tip "When a model feels slow"
    Try fewer questions or a shorter written answer first. If necessary, select a
    smaller installed model.

**Next:** [Troubleshoot a model problem](../help/troubleshooting.md#the-model-is-offline-or-missing)
