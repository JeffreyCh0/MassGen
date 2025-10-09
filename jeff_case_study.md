uv run python -m massgen.cli --config claude_code_context_sharing.yaml "Develop a calculator website."

uv run python -m massgen.cli --config jeff.yaml 'Consider the following sorting algorithm, given in Python-like pseudocode.

def sort(a,n):
  if n > 1:
    sort(a, n-1)
    if a[n-1] < a[n-2]:
      swap(a[n-1], a[n-2])
      sort(a, n-1)

What is its time complexity in the worst case?

Answer Choices:
A. O(n)
B. O(n log n)
C. O(n^2)
D. O(n^3)
E. O(2^n)
F. does not terminate'

# answer is D

uv run python -m massgen.cli --config jeff.yaml "use html to make a super mario game."

uv run python -m massgen.cli --config jeff.yaml 'I have $3000 and live in New York City. Make a travel plan for Oct 19th - Oct 23rd 2025 to Seattle. I love nature, the beach and museums.'

uv run python -m massgen.cli --config jeff.yaml 'Solve the following Kaggle challenge and generate the final csv file: https://www.kaggle.com/competitions/titanic'

uv run python -m massgen.cli --config jeff.yaml 'Make a PR for the feature update in this issue: https://github.com/Leezekun/MassGen/issues/276'