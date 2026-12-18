# How much electricity does agentic coding use?

An hour spent reviewing a patch can involve a handful of requests. An unattended agent may keep calling a model and reading a large codebase. Duration alone cannot identify the workload.

## Where the estimate comes from

The [Microsoft Research Copilot study, Tables 3 and 4](https://www.microsoft.com/en-us/research/wp-content/uploads/2026/08/ghcp_traces-6.pdf#page=4) reports production usage. The site's public claim is `au-043`. A turn is a user request and can involve several model calls. The study reports tokens and time. Electricity is modeled separately.

| Tokens per request | Median-sized example | Mean-sized example |
| --- | ---: | ---: |
| All input | 227,600 | 582,500 |
| Cached input | 217,200 | 545,300 |
| Fresh input by subtraction | 10,400 | 37,200 |
| Output | 1,900 | 4,000 |

Subtracting the cached median from the input median gives a useful example. It cannot recover the median of fresh tokens across requests. The mean difference does give the mean fresh input when the underlying requests match. Both examples hold the token counts fixed while the user varies the pace.

Six requests per hour approximates the ratio of average turns to average elapsed session time, 6.1 requests in 62.6 minutes. The short session medians, three turns and 4.2 minutes, illustrate why extrapolating a short burst to a full hour produces very different results. Neither calculation measures a typical person's active hour. The three pace settings are scenarios.

## Reproducing the default estimates

For each request, count fresh input and a fraction of cached input, then add output. Multiply by the facility overhead ratio, called power usage effectiveness, and by requests per hour.

```text
data center Wh = requests × 1.10 ×
    ((fresh + 0.10 × cached) × 0.29 + output × 0.87) / 1,000
```

The energy rates in Wh per thousand tokens come from the [public model inputs](../site/data/resource-model.json), particularly `ei_in`, `ei_out`, `cache_share` and `pue_hyper`. The cached fraction is an assumption. The model tests 1% through 25% as well as varying the energy rates, network and overhead. The resulting range shows sensitivity to these inputs. It cannot tell a reader how many users fall in that range.

| Six requests in one hour | Data center | Weekly activity including network | Input extremes for that activity |
| --- | ---: | ---: | ---: |
| Median-sized example | 72.39 Wh | 72.47 Wh | 17.98 to 328.50 Wh |
| Mean-sized example | 198.54 Wh | 198.62 Wh | 47.04 to 860.38 Wh |

The weekly view charges screen and router time separately so overlapping activities do not duplicate it. The AI chart shows both examples. At the default settings the whole-hour totals include 10 Wh for the router and 2 Wh for the phone, giving 84.47 Wh and 210.62 Wh. The Explorer's hourly catalog keeps the mean-sized workload. Older saved scenarios retain the mean-sized setting. The weekly profile also changes estimated emissions, water and usage-based price. It does not change the estimates for all users combined.

## Other evidence and its limits

Parallel Search surfaced several independent checks. [Re-Reading Is Not Free](https://arxiv.org/html/2611.20873) examines repeated cached context in software engineering. Its modeled workloads help explain why treating every cached token as free would understate some workloads. [Projet Celsius](https://projetcelsius.com/en/ai/database/tasks/coding-agent-1-hour?onglet=composition) defines its hour as a continuous chain of autonomous steps. That workload differs from interactive requests while a developer reviews changes. Neither source supplies a metered conversion factor for the Copilot sample.

The calculations live in [resource_model.py](../scripts/resource_model.py) and [resource-model.js](../site/assets/js/resource-model.js). Run `python -m pytest -q tests/test_coding_profiles.py` to compare the weekly estimates for each size and pace against the public site.
